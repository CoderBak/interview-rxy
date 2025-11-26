"""
Higgs-Audio TTS 服务端 - 运行在 GPU 服务器上
使用 bosonai/higgs-audio-v2-generation-3B-base 模型提供高质量文本转语音服务
"""
import os
import asyncio
import argparse
import io
import time
import traceback
import urllib.parse
from typing import Optional, Dict, Any, List
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends
from fastapi.responses import Response, StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import torch
import torchaudio
import soundfile as sf
import numpy as np
import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

# 设置日志
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

# 创建日志目录
log_dir = "./log"
if not os.path.exists(log_dir):
    log_dir = "."

# 添加文件处理器
file_handler = RotatingFileHandler(
    f'{log_dir}/higgs-tts.log',
    maxBytes=10*1024*1024,  # 10MB
    backupCount=5
)
file_handler.setFormatter(logging.Formatter(
    '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
))
logger.addHandler(file_handler)

# 添加控制台处理器
console_handler = logging.StreamHandler()
console_handler.setFormatter(logging.Formatter(
    '%(asctime)s - %(levelname)s - %(message)s'
))
logger.addHandler(console_handler)

# 导入 Higgs-Audio 相关模块
try:
    from boson_multimodal.serve.serve_engine import HiggsAudioServeEngine, HiggsAudioResponse
    from boson_multimodal.data_types import ChatMLSample, Message, AudioContent, TextContent
    from boson_multimodal.audio_processing.higgs_audio_tokenizer import load_higgs_audio_tokenizer
except ImportError as e:
    logger.error(f"Failed to import Higgs-Audio modules: {e}")
    logger.error("Please install: pip install -e /root/shx/2/higgs-audio")
    raise

# 全局变量
serve_engine = None
audio_tokenizer = None
model_lock = asyncio.Lock()

# 预定义的音色文件路径（相对于 higgs-audio 目录）
VOICE_PROMPTS_DIR = Path("examples/voice_prompts")

# 可用的预定义音色（完整16种）
AVAILABLE_VOICES = {
    "belinda": {"name": "Belinda", "description": "Belinda voice"},
    "bigbang_amy": {"name": "Amy", "description": "Amy from The Big Bang Theory"},
    "bigbang_sheldon": {"name": "Sheldon", "description": "Sheldon from The Big Bang Theory"},
    "broom_salesman": {"name": "Broom Salesman", "description": "Broom salesman voice"},
    "chadwick": {"name": "Chadwick", "description": "Chadwick voice"},
    "en_man": {"name": "English Man", "description": "English male voice"},
    "en_woman": {"name": "English Woman", "description": "English female voice"},
    "fiftyshades_anna": {"name": "Anna", "description": "Anna from Fifty Shades"},
    "mabaoguo": {"name": "马保国", "description": "Ma Baoguo voice"},
    "mabel": {"name": "Mabel", "description": "Mabel voice"},
    "shrek_donkey": {"name": "Donkey", "description": "Donkey from Shrek"},
    "shrek_donkey_es": {"name": "Donkey (Spanish)", "description": "Donkey from Shrek (Spanish)"},
    "shrek_fiona": {"name": "Fiona", "description": "Fiona from Shrek"},
    "shrek_shrek": {"name": "Shrek", "description": "Shrek voice"},
    "vex": {"name": "Vex", "description": "Vex voice"},
    "zh_man_sichuan": {"name": "四川话男声", "description": "Sichuan dialect male voice"},
}

# API认证
security = HTTPBearer()
API_KEY = os.environ.get("TTS_API_KEY", "tts-key")

# 模型配置
MODEL_PATH = os.environ.get("HIGGS_MODEL_PATH", "bosonai/higgs-audio-v2-generation-3B-base")
AUDIO_TOKENIZER_PATH = os.environ.get("HIGGS_TOKENIZER_PATH", "bosonai/higgs-audio-v2-tokenizer")

class TTSRequest(BaseModel):
    text: str
    style_key: str = "friendly"
    # Higgs-Audio 生成参数
    temperature: float = 0.7
    top_p: float = 0.95
    top_k: int = 50
    max_new_tokens: int = 1024
    use_cache: bool = True

class VoiceCloneRequest(BaseModel):
    text: str
    voice_id: str  # 预定义的音色ID
    # Higgs-Audio 生成参数
    temperature: float = 0.7
    top_p: float = 0.95
    top_k: int = 50
    max_new_tokens: int = 1024
    ras_win_len: int = 7
    ras_win_max_num_repeat: int = 2

class BatchTTSRequest(BaseModel):
    texts: List[str]
    style_key: str = "friendly"
    temperature: float = 0.7
    top_p: float = 0.95
    top_k: int = 50

# 预定义的访谈风格和场景描述
STYLE_PROMPTS = {
    "friendly": {
        "scene": "Audio is recorded from a quiet room. The speaker is warm and friendly.",
        "voice": "warm and engaging voice",
        "params": {"temperature": 0.7, "top_p": 0.95}
    },
    "professional": {
        "scene": "Audio is recorded in a professional studio. The speaker is formal and articulate.",
        "voice": "clear and professional voice",
        "params": {"temperature": 0.6, "top_p": 0.9}
    },
    "inspiring": {
        "scene": "Audio is recorded with enthusiasm. The speaker is passionate and motivating.",
        "voice": "energetic and inspiring voice",
        "params": {"temperature": 0.8, "top_p": 0.95}
    },
    "casual": {
        "scene": "Audio is recorded in a relaxed environment. The speaker is casual and conversational.",
        "voice": "relaxed and conversational voice",
        "params": {"temperature": 0.75, "top_p": 0.95}
    }
}

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """验证API密钥"""
    if credentials.credentials != API_KEY:
        raise HTTPException(status_code=403, detail="Invalid API key")
    return credentials.credentials

async def load_higgs_model():
    """加载 Higgs-Audio 模型"""
    global serve_engine, audio_tokenizer
    
    if serve_engine is not None:
        return serve_engine
    
    try:
        logger.info("Loading Higgs-Audio model...")
        
        # 检查GPU可用性
        if torch.cuda.is_available():
            device = "cuda"
            logger.info(f"Using GPU: {torch.cuda.get_device_name()}")
            logger.info(f"GPU Memory: {torch.cuda.get_device_properties(0).total_memory / 1024**3:.2f} GB")
        else:
            device = "cpu"
            logger.warning("CUDA not available, using CPU (will be slow)")
        
        # 加载模型
        logger.info(f"Loading model from: {MODEL_PATH}")
        logger.info(f"Loading tokenizer from: {AUDIO_TOKENIZER_PATH}")
        
        serve_engine = HiggsAudioServeEngine(
            model_name_or_path=MODEL_PATH,
            audio_tokenizer_name_or_path=AUDIO_TOKENIZER_PATH,
            device=device
        )
        
        # 加载音频分词器（用于音色克隆）
        audio_tokenizer = load_higgs_audio_tokenizer(AUDIO_TOKENIZER_PATH, device=device)
        
        logger.info("Higgs-Audio model loaded successfully!")
        return serve_engine
        
    except Exception as e:
        logger.error(f"Failed to load Higgs-Audio model: {str(e)}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Model loading failed: {str(e)}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时加载模型
    logger.info("Starting Higgs-Audio TTS Server...")
    await load_higgs_model()
    yield
    # 关闭时清理资源
    logger.info("Shutting down Higgs-Audio TTS Server...")

# 创建FastAPI应用
app = FastAPI(
    title="Higgs-Audio TTS Service",
    description="High-quality Text-to-Speech service using Higgs-Audio V2",
    version="1.0.0",
    lifespan=lifespan
)

# CORS配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境应该限制具体域名
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health_check():
    """健康检查接口"""
    try:
        model = await load_higgs_model()
        gpu_info = {}
        
        if torch.cuda.is_available():
            gpu_info = {
                "device_count": torch.cuda.device_count(),
                "current_device": torch.cuda.current_device(),
                "device_name": torch.cuda.get_device_name(),
                "memory_allocated": f"{torch.cuda.memory_allocated() / 1024**3:.2f} GB",
                "memory_reserved": f"{torch.cuda.memory_reserved() / 1024**3:.2f} GB"
            }
        
        return {
            "status": "healthy",
            "model_loaded": model is not None,
            "gpu_available": torch.cuda.is_available(),
            "model_info": {
                "name": "Higgs-Audio-V2-3B",
                "device": "cuda" if torch.cuda.is_available() else "cpu"
            },
            "gpu_info": gpu_info,
            "version": "1.0.0"
        }
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return {
            "status": "unhealthy",
            "error": str(e),
            "model_loaded": False,
            "gpu_available": torch.cuda.is_available()
        }

@app.get("/tts/voices")
async def get_voices(token: str = Depends(verify_token)):
    """获取可用语音列表（包括预定义音色）"""
    voices = []
    
    # 添加预定义的音色
    for voice_id, voice_info in AVAILABLE_VOICES.items():
        voice_file = VOICE_PROMPTS_DIR / f"{voice_id}.wav"
        if voice_file.exists():
            voices.append({
                "id": voice_id,
                "name": voice_info["name"],
                "description": voice_info["description"],
                "type": "cloned",
                "available": True
            })
    
    # 添加风格化语音（不需要音色克隆）
    for style_id, style_info in STYLE_PROMPTS.items():
        voices.append({
            "id": style_id,
            "name": {
                "friendly": "友好温暖",
                "professional": "专业正式", 
                "inspiring": "启发引导",
                "casual": "轻松活泼"
            }.get(style_id, style_id),
            "description": style_info["scene"],
            "type": "style",
            "available": True
        })
    
    return {"voices": voices}

@app.post("/tts/generate")
async def generate_speech(
    request: TTSRequest,
    token: str = Depends(verify_token)
):
    """生成语音"""
    async with model_lock:
        try:
            start_time = time.time()
            logger.info(f"Generating speech for text: '{request.text[:50]}...' with style: {request.style_key}")
            
            # 加载模型
            model = await load_higgs_model()
            if model is None:
                raise HTTPException(status_code=500, detail="Model not loaded")
            
            # 验证输入
            if not request.text or len(request.text.strip()) == 0:
                raise HTTPException(status_code=400, detail="Text cannot be empty")
            
            if len(request.text) > 2000:
                raise HTTPException(status_code=400, detail="Text too long (max 2000 characters)")
            
            # 获取风格配置
            style_config = STYLE_PROMPTS.get(request.style_key, STYLE_PROMPTS["friendly"])
            
            # 构建系统提示
            system_prompt = (
                f"Generate audio following instruction.\n\n"
                f"<|scene_desc_start|>\n{style_config['scene']}\n<|scene_desc_end|>"
            )
            
            # 构建消息
            messages = [
                Message(
                    role="system",
                    content=system_prompt,
                ),
                Message(
                    role="user",
                    content=request.text,
                )
            ]
            
            # 合并风格参数和请求参数
            generation_params = style_config.get("params", {}).copy()
            generation_params.update({
                "temperature": request.temperature,
                "top_p": request.top_p,
                "top_k": request.top_k,
                "max_new_tokens": request.max_new_tokens
            })
            
            logger.info(f"Using generation params: {generation_params}")
            
            # 生成音频
            output: HiggsAudioResponse = model.generate(
                chat_ml_sample=ChatMLSample(messages=messages),
                stop_strings=["<|end_of_text|>", "<|eot_id|>"],
                **generation_params
            )
            
            if output.audio is None:
                raise HTTPException(status_code=500, detail="Audio generation failed")
            
            # 转换音频数据
            audio_data = output.audio
            sample_rate = output.sampling_rate
            
            # 检查音频数据
            if len(audio_data) == 0:
                raise HTTPException(status_code=500, detail="Generated audio is empty")
            
            # 保存为WAV格式
            audio_buffer = io.BytesIO()
            # 确保音频数据是正确的形状
            if len(audio_data.shape) == 1:
                audio_data = audio_data[np.newaxis, :]
            sf.write(audio_buffer, audio_data.T, sample_rate, format='WAV')
            audio_buffer.seek(0)
            audio_bytes = audio_buffer.read()
            
            generation_time = time.time() - start_time
            audio_duration = len(audio_data.flatten()) / sample_rate
            
            logger.info(f"Speech generated successfully in {generation_time:.2f}s, audio duration: {audio_duration:.2f}s")
            if output.generated_text:
                logger.info(f"Generated text: {output.generated_text}")
            
            # 对生成的文本进行 URL 编码以避免 HTTP 头部编码问题
            encoded_text = urllib.parse.quote(output.generated_text or "", safe='')
            
            return Response(
                content=audio_bytes,
                media_type="audio/wav",
                headers={
                    "Content-Disposition": "attachment; filename=speech.wav",
                    "X-Generation-Time": str(generation_time),
                    "X-Audio-Duration": str(audio_duration),
                    "X-Generated-Text": encoded_text,
                    "X-Style": request.style_key,
                    "X-Sample-Rate": str(sample_rate)
                }
            )
            
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"TTS generation error: {str(e)}")
            logger.error(traceback.format_exc())
            raise HTTPException(status_code=500, detail=str(e))

@app.post("/tts/generate-with-voice")
async def generate_with_voice(
    request: VoiceCloneRequest,
    token: str = Depends(verify_token)
):
    """使用预定义音色生成语音（音色克隆）"""
    async with model_lock:
        try:
            start_time = time.time()
            logger.info(f"Generating speech with voice: {request.voice_id}, text: '{request.text[:50]}...'")
            
            # 加载模型
            model = await load_higgs_model()
            if model is None:
                raise HTTPException(status_code=500, detail="Model not loaded")
            
            # 验证输入
            if not request.text or len(request.text.strip()) == 0:
                raise HTTPException(status_code=400, detail="Text cannot be empty")
            
            if len(request.text) > 2000:
                raise HTTPException(status_code=400, detail="Text too long (max 2000 characters)")
            
            # 检查音色文件是否存在
            if request.voice_id not in AVAILABLE_VOICES:
                raise HTTPException(status_code=404, detail=f"Voice '{request.voice_id}' not found")
            
            voice_audio_path = VOICE_PROMPTS_DIR / f"{request.voice_id}.wav"
            voice_text_path = VOICE_PROMPTS_DIR / f"{request.voice_id}.txt"
            
            if not voice_audio_path.exists():
                raise HTTPException(status_code=404, detail=f"Voice audio file not found: {request.voice_id}")
            
            # 读取参考音频的转录文本
            ref_transcript = ""
            if voice_text_path.exists():
                with open(voice_text_path, 'r', encoding='utf-8') as f:
                    ref_transcript = f.read().strip()
            
            # 构建消息（包含音色克隆的上下文）
            # HiggsAudioServeEngine 会自动处理 AudioContent 中的音频
            messages = [
                Message(
                    role="system",
                    content="Generate audio following instruction.",
                ),
                Message(
                    role="user",
                    content=ref_transcript or "Sample voice for cloning.",
                ),
                Message(
                    role="assistant",
                    content=AudioContent(audio_url=str(voice_audio_path)),
                ),
                Message(
                    role="user",
                    content=request.text,
                )
            ]
            
            # 生成参数
            generation_params = {
                "temperature": request.temperature,
                "top_p": request.top_p,
                "top_k": request.top_k,
                "max_new_tokens": request.max_new_tokens,
                "ras_win_len": request.ras_win_len,
                "ras_win_max_num_repeat": request.ras_win_max_num_repeat
            }
            
            logger.info(f"Using generation params: {generation_params}")
            logger.info(f"Reference audio: {voice_audio_path}")
            
            # 生成音频（带音色克隆）
            # HiggsAudioServeEngine 会自动从 AudioContent 中提取并编码音频
            output: HiggsAudioResponse = model.generate(
                chat_ml_sample=ChatMLSample(messages=messages),
                stop_strings=["<|end_of_text|>", "<|eot_id|>"],
                **generation_params
            )
            
            if output.audio is None:
                raise HTTPException(status_code=500, detail="Audio generation failed")
            
            # 转换音频数据
            audio_data = output.audio
            sample_rate = output.sampling_rate
            
            # 检查音频数据
            if len(audio_data) == 0:
                raise HTTPException(status_code=500, detail="Generated audio is empty")
            
            # 保存为WAV格式
            audio_buffer = io.BytesIO()
            if len(audio_data.shape) == 1:
                audio_data = audio_data[np.newaxis, :]
            sf.write(audio_buffer, audio_data.T, sample_rate, format='WAV')
            audio_buffer.seek(0)
            audio_bytes = audio_buffer.read()
            
            generation_time = time.time() - start_time
            audio_duration = len(audio_data.flatten()) / sample_rate
            
            logger.info(f"Speech generated with voice cloning in {generation_time:.2f}s, duration: {audio_duration:.2f}s")
            
            return Response(
                content=audio_bytes,
                media_type="audio/wav",
                headers={
                    "Content-Disposition": "attachment; filename=speech.wav",
                    "X-Generation-Time": str(generation_time),
                    "X-Audio-Duration": str(audio_duration),
                    "X-Voice-Id": request.voice_id,
                    "X-Sample-Rate": str(sample_rate)
                }
            )
            
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Voice cloning error: {str(e)}")
            logger.error(traceback.format_exc())
            raise HTTPException(status_code=500, detail=str(e))

@app.post("/tts/generate-stream")
async def generate_speech_stream(
    request: TTSRequest,
    token: str = Depends(verify_token)
):
    """流式生成语音（实验性功能）"""
    async def audio_stream():
        try:
            # 这里可以实现流式生成逻辑
            # 目前先使用完整生成然后分块返回
            response = await generate_speech(request, token)
            audio_data = response.body
            
            # 分块大小（字节）
            chunk_size = 8192
            
            for i in range(0, len(audio_data), chunk_size):
                yield audio_data[i:i+chunk_size]
                await asyncio.sleep(0.01)  # 小延迟模拟流式
                
        except Exception as e:
            logger.error(f"Stream generation error: {str(e)}")
            yield b""
    
    return StreamingResponse(
        audio_stream(),
        media_type="audio/wav",
        headers={
            "Content-Disposition": "attachment; filename=speech.wav",
            "X-Style": request.style_key
        }
    )

@app.post("/tts/batch")
async def batch_generate_speech(
    request: BatchTTSRequest,
    token: str = Depends(verify_token)
):
    """批量生成语音"""
    async with model_lock:
        try:
            start_time = time.time()
            logger.info(f"Batch generating speech for {len(request.texts)} texts")
            
            model = await load_higgs_model()
            if model is None:
                raise HTTPException(status_code=500, detail="Model not loaded")
            
            if len(request.texts) > 10:
                raise HTTPException(status_code=400, detail="Too many texts (max 10)")
            
            results = []
            style_config = STYLE_PROMPTS.get(request.style_key, STYLE_PROMPTS["friendly"])
            
            for i, text in enumerate(request.texts):
                if not text or len(text.strip()) == 0:
                    continue
                    
                if len(text) > 1000:
                    text = text[:1000]
                
                # 构建系统提示
                system_prompt = (
                    f"Generate audio following instruction.\n\n"
                    f"<|scene_desc_start|>\n{style_config['scene']}\n<|scene_desc_end|>"
                )
                
                messages = [
                    Message(
                        role="system",
                        content=system_prompt,
                    ),
                    Message(
                        role="user",
                        content=text,
                    )
                ]
                
                generation_params = style_config.get("params", {}).copy()
                generation_params.update({
                    "temperature": request.temperature,
                    "top_p": request.top_p,
                    "top_k": request.top_k,
                    "max_new_tokens": 1024
                })
                
                output: HiggsAudioResponse = model.generate(
                    chat_ml_sample=ChatMLSample(messages=messages),
                    stop_strings=["<|end_of_text|>", "<|eot_id|>"],
                    **generation_params
                )
                
                if output.audio is not None:
                    audio_buffer = io.BytesIO()
                    audio_data = output.audio
                    if len(audio_data.shape) == 1:
                        audio_data = audio_data[np.newaxis, :]
                    sf.write(audio_buffer, audio_data.T, output.sampling_rate, format='WAV')
                    audio_buffer.seek(0)
                    
                    import base64
                    audio_base64 = base64.b64encode(audio_buffer.read()).decode('utf-8')
                    
                    results.append({
                        "index": i,
                        "text": text,
                        "audio_base64": audio_base64,
                        "generated_text": output.generated_text,
                        "sample_rate": output.sampling_rate
                    })
            
            generation_time = time.time() - start_time
            logger.info(f"Batch generation completed in {generation_time:.2f}s")
            
            return {
                "results": results,
                "generation_time": generation_time,
                "style": request.style_key
            }
            
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Batch TTS generation error: {str(e)}")
            raise HTTPException(status_code=500, detail=str(e))

@app.get("/tts/status")
async def get_status(token: str = Depends(verify_token)):
    """获取服务状态"""
    try:
        model = await load_higgs_model()
        
        return {
            "service": "Higgs-Audio TTS",
            "version": "1.0.0",
            "model_loaded": model is not None,
            "gpu_available": torch.cuda.is_available(),
            "supported_styles": list(STYLE_PROMPTS.keys()),
            "max_text_length": 2000,
            "audio_format": "WAV",
            "model_info": {
                "name": "Higgs-Audio-V2-3B",
                "parameters": "3.6B LLM + 2.2B audio adapter"
            }
        }
    except Exception as e:
        logger.error(f"Status check failed: {str(e)}")
        return {
            "service": "Higgs-Audio TTS",
            "version": "1.0.0", 
            "error": str(e),
            "model_loaded": False
        }

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Higgs-Audio TTS Server")
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind to")
    parser.add_argument("--port", default=8001, type=int, help="Port to bind to")
    parser.add_argument("--workers", default=1, type=int, help="Number of worker processes")
    parser.add_argument("--model-path", help="Path to Higgs-Audio model")
    parser.add_argument("--tokenizer-path", help="Path to Higgs-Audio tokenizer")
    
    args = parser.parse_args()
    
    # 设置模型路径
    if args.model_path:
        os.environ["HIGGS_MODEL_PATH"] = args.model_path
    if args.tokenizer_path:
        os.environ["HIGGS_TOKENIZER_PATH"] = args.tokenizer_path
    
    import uvicorn
    
    logger.info(f"Starting Higgs-Audio TTS Server on {args.host}:{args.port}")
    
    uvicorn.run(
        "higgs_tts_server:app",
        host=args.host,
        port=args.port,
        workers=args.workers,
        log_level="info",
        access_log=True
    )