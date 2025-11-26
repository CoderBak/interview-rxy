#!/usr/bin/env python3
"""
视频录制服务器
监听 8002 端口，接收访谈过程中的视频流并保存
运行在 GPU 服务器上，通过 frp 映射到本机的 8002 端口
"""

import os
import json
import time
import asyncio
import logging
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any

import aiofiles
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, File, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel
import uvicorn
import torch
from PIL import Image
from transformers import AutoModel, AutoTokenizer

# 设置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 配置
VIDEO_SAVE_DIR = Path("videos")  # GPU 服务器上的视频保存目录
VIDEO_SAVE_DIR.mkdir(parents=True, exist_ok=True)

SCREENSHOT_SAVE_DIR = Path("screenshots")  # GPU 服务器上的截图保存目录
SCREENSHOT_SAVE_DIR.mkdir(parents=True, exist_ok=True)

# 创建 FastAPI 应用
app = FastAPI(title="Interview Video Recording Server", version="1.0.0")

# 配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境应该限制具体域名
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 数据模型
class RecordingSession(BaseModel):
    """录制会话信息"""
    interview_id: str
    question_index: int
    user_id: Optional[str] = None
    timestamp: str = None
    
    def __init__(self, **data):
        super().__init__(**data)
        if not self.timestamp:
            self.timestamp = datetime.now().isoformat()

class RecordingStatus(BaseModel):
    """录制状态"""
    is_recording: bool
    session_id: Optional[str] = None
    start_time: Optional[str] = None
    duration: Optional[float] = None
    file_path: Optional[str] = None

# 全局状态管理
active_recordings: Dict[str, Dict[str, Any]] = {}
active_screenshot_sessions: Dict[str, Dict[str, Any]] = {}

# MiniCPM-o 模型初始化
minicpm_model = None
minicpm_tokenizer = None

def initialize_minicpm_model():
    """初始化MiniCPM-o模型用于面部表情分析"""
    global minicpm_model, minicpm_tokenizer
    try:
        logger.info("正在初始化MiniCPM-o模型...")
        
        # 加载模型
        minicpm_model = AutoModel.from_pretrained(
            '/fs/fast/u2023202305/models/openbmb/MiniCPM-o-2_6',
            trust_remote_code=True,
            attn_implementation='sdpa',
            torch_dtype=torch.bfloat16,
            init_vision=True,
            init_audio=False,  # 不需要音频功能
            init_tts=False      # 不需要TTS功能
        )
        minicpm_model = minicpm_model.eval().cuda()
        
        # 加载tokenizer
        minicpm_tokenizer = AutoTokenizer.from_pretrained(
            '/fs/fast/u2023202305/models/openbmb/MiniCPM-o-2_6', 
            trust_remote_code=True
        )
        
        logger.info("MiniCPM-o模型初始化成功")
        return True
    except Exception as e:
        logger.error(f"MiniCPM-o模型初始化失败: {e}")
        return False

@app.get("/")
async def root():
    """健康检查端点"""
    return {
        "status": "ok",
        "service": "Video Recording Server",
        "port": 8002,
        "active_recordings": len(active_recordings)
    }

@app.get("/health")
async def health_check():
    """详细的健康检查"""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "storage": {
            "video_dir": str(VIDEO_SAVE_DIR),
            "screenshot_dir": str(SCREENSHOT_SAVE_DIR),
            "exists": VIDEO_SAVE_DIR.exists() and SCREENSHOT_SAVE_DIR.exists(),
            "writable": os.access(VIDEO_SAVE_DIR, os.W_OK) and os.access(SCREENSHOT_SAVE_DIR, os.W_OK)
        },
        "active_video_sessions": len(active_recordings),
        "active_screenshot_sessions": len(active_screenshot_sessions)
    }

@app.post("/recording/start")
async def start_recording(session: RecordingSession):
    """
    开始录制会话
    前端在用户开始回答问题时调用
    """
    try:
        # 生成会话ID
        session_id = f"{session.interview_id}_{session.question_index}_{int(time.time())}"
        
        # 创建访谈专属目录
        interview_dir = VIDEO_SAVE_DIR / session.interview_id
        interview_dir.mkdir(parents=True, exist_ok=True)
        
        # 生成视频文件名（默认使用mp4格式，质量更好）
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        video_filename = f"question_{session.question_index}_{timestamp}.mp4"
        video_path = interview_dir / video_filename
        
        # 记录会话信息
        active_recordings[session_id] = {
            "session": session.dict(),
            "start_time": time.time(),
            "video_path": str(video_path),
            "chunks": [],
            "status": "recording"
        }
        
        logger.info(f"Started recording session: {session_id}")
        logger.info(f"Video will be saved to: {video_path}")
        
        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "message": "Recording started",
            "video_path": str(video_path)
        })
        
    except Exception as e:
        logger.error(f"Failed to start recording: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/recording/chunk/{session_id}")
async def upload_chunk(session_id: str, chunk: UploadFile = File(...)):
    """
    接收视频数据块
    前端定期发送视频数据块（例如每秒一次）
    """
    try:
        if session_id not in active_recordings:
            raise HTTPException(status_code=404, detail="Recording session not found")
        
        if active_recordings[session_id]["status"] != "recording":
            raise HTTPException(status_code=400, detail="Session is not in recording state")
        
        # 读取数据块
        data = await chunk.read()
        
        # 检测文件类型并相应处理
        file_ext = chunk.filename.split('.')[-1] if '.' in chunk.filename else 'mp4'
        logger.debug(f"Received {file_ext} chunk for session {session_id}, size: {len(data)} bytes")
        
        # 如果接收到的是mp4格式，可能需要更新文件路径
        current_path = active_recordings[session_id]["video_path"]
        if file_ext == 'mp4' and current_path.endswith('.webm'):
            # 更新文件扩展名为mp4
            new_path = current_path.replace('.webm', '.mp4')
            active_recordings[session_id]["video_path"] = new_path
            video_path = Path(new_path)
        else:
            video_path = Path(current_path)
        
        # 保存到临时缓冲区
        active_recordings[session_id]["chunks"].append(data)
        
        # 实时写入文件（减少内存占用）
        async with aiofiles.open(video_path, 'ab') as f:
            await f.write(data)
        
        # 清空已写入的缓冲区
        active_recordings[session_id]["chunks"] = []
        
        return JSONResponse({
            "success": True,
            "message": "Chunk received",
            "bytes_received": len(data),
            "format": file_ext
        })
        
    except Exception as e:
        logger.error(f"Failed to upload chunk: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/recording/stop/{session_id}")
async def stop_recording(session_id: str):
    """
    停止录制
    前端在用户完成回答或进入下一题时调用
    """
    try:
        if session_id not in active_recordings:
            raise HTTPException(status_code=404, detail="Recording session not found")
        
        session_info = active_recordings[session_id]
        
        # 计算录制时长
        duration = time.time() - session_info["start_time"]
        
        # 如果还有未写入的数据块，写入文件
        if session_info["chunks"]:
            video_path = Path(session_info["video_path"])
            async with aiofiles.open(video_path, 'ab') as f:
                for chunk in session_info["chunks"]:
                    await f.write(chunk)
        
        # 更新状态
        session_info["status"] = "completed"
        session_info["duration"] = duration
        session_info["end_time"] = time.time()
        
        # 生成元数据文件
        metadata_path = Path(session_info["video_path"]).with_suffix('.json')
        metadata = {
            "session_id": session_id,
            "interview_id": session_info["session"]["interview_id"],
            "question_index": session_info["session"]["question_index"],
            "start_time": datetime.fromtimestamp(session_info["start_time"]).isoformat(),
            "end_time": datetime.fromtimestamp(session_info["end_time"]).isoformat(),
            "duration": duration,
            "video_file": os.path.basename(session_info["video_path"]),
            "file_size": os.path.getsize(session_info["video_path"]) if os.path.exists(session_info["video_path"]) else 0
        }
        
        async with aiofiles.open(metadata_path, 'w') as f:
            await f.write(json.dumps(metadata, indent=2, ensure_ascii=False))
        
        # 从活动会话中移除（可选：保留一段时间用于查询）
        completed_session = active_recordings.pop(session_id)
        
        logger.info(f"Stopped recording session: {session_id}, duration: {duration:.2f}s")
        logger.info(f"Video saved to: {session_info['video_path']}")
        
        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "duration": duration,
            "video_path": session_info["video_path"],
            "metadata_path": str(metadata_path),
            "file_size": metadata["file_size"]
        })
        
    except Exception as e:
        logger.error(f"Failed to stop recording: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.websocket("/recording/stream/{session_id}")
async def websocket_stream(websocket: WebSocket, session_id: str):
    """
    WebSocket 端点用于实时视频流传输
    支持更低延迟的实时录制
    """
    await websocket.accept()
    
    try:
        # 验证会话
        if session_id not in active_recordings:
            await websocket.send_json({
                "error": "Session not found"
            })
            await websocket.close()
            return
        
        video_path = Path(active_recordings[session_id]["video_path"])
        
        # 打开文件准备写入
        async with aiofiles.open(video_path, 'ab') as f:
            while True:
                # 接收二进制数据
                data = await websocket.receive_bytes()
                
                # 写入文件
                await f.write(data)
                
                # 发送确认
                await websocket.send_json({
                    "status": "received",
                    "bytes": len(data)
                })
                
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for session {session_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.close()

@app.get("/recording/status/{session_id}")
async def get_recording_status(session_id: str):
    """获取录制状态"""
    if session_id not in active_recordings:
        return JSONResponse({
            "success": False,
            "message": "Session not found"
        }, status_code=404)
    
    session_info = active_recordings[session_id]
    duration = time.time() - session_info["start_time"] if session_info["status"] == "recording" else session_info.get("duration", 0)
    
    return RecordingStatus(
        is_recording=session_info["status"] == "recording",
        session_id=session_id,
        start_time=datetime.fromtimestamp(session_info["start_time"]).isoformat(),
        duration=duration,
        file_path=session_info["video_path"]
    )

@app.get("/videos/{interview_id}")
async def list_interview_videos(interview_id: str):
    """列出某个访谈的所有视频"""
    interview_dir = VIDEO_SAVE_DIR / interview_id
    
    if not interview_dir.exists():
        return JSONResponse({
            "success": False,
            "message": "No videos found for this interview"
        }, status_code=404)
    
    videos = []
    # 支持多种视频格式
    video_files = list(interview_dir.glob("*.mp4")) + list(interview_dir.glob("*.webm"))
    for video_file in video_files:
        metadata_file = video_file.with_suffix('.json')
        metadata = {}
        
        if metadata_file.exists():
            with open(metadata_file, 'r') as f:
                metadata = json.load(f)
        
        videos.append({
            "filename": video_file.name,
            "path": str(video_file),
            "size": video_file.stat().st_size,
            "created": datetime.fromtimestamp(video_file.stat().st_ctime).isoformat(),
            "metadata": metadata
        })
    
    return JSONResponse({
        "success": True,
        "interview_id": interview_id,
        "videos": sorted(videos, key=lambda x: x["created"])
    })

@app.get("/videos/{interview_id}/{filename}")
async def get_video(interview_id: str, filename: str):
    """下载指定的视频文件"""
    video_path = VIDEO_SAVE_DIR / interview_id / filename
    
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Video not found")
    
    return FileResponse(
        path=video_path,
        media_type="video/webm",
        filename=filename
    )

@app.delete("/videos/{interview_id}")
async def delete_interview_videos(interview_id: str):
    """删除某个访谈的所有视频"""
    interview_dir = VIDEO_SAVE_DIR / interview_id
    
    if not interview_dir.exists():
        return JSONResponse({
            "success": False,
            "message": "No videos found for this interview"
        }, status_code=404)
    
    try:
        # 删除所有视频和元数据文件
        for file in interview_dir.iterdir():
            file.unlink()
        
        # 删除目录
        interview_dir.rmdir()
        
        logger.info(f"Deleted all videos for interview: {interview_id}")
        
        return JSONResponse({
            "success": True,
            "message": f"All videos for interview {interview_id} have been deleted"
        })
        
    except Exception as e:
        logger.error(f"Failed to delete videos: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.on_event("startup")
async def startup_event():
    """服务启动时的初始化"""
    logger.info("Video Recording Server started")
    logger.info(f"Video save directory: {VIDEO_SAVE_DIR}")
    logger.info(f"Screenshot save directory: {SCREENSHOT_SAVE_DIR}")
    logger.info(f"Server listening on port 8002")
    
    # 确保视频目录存在
    VIDEO_SAVE_DIR.mkdir(parents=True, exist_ok=True)
    SCREENSHOT_SAVE_DIR.mkdir(parents=True, exist_ok=True)
    
    # 初始化MiniCPM-o模型（异步初始化，不阻塞服务启动）
    logger.info("准备初始化MiniCPM-o模型...")
    asyncio.create_task(asyncio.to_thread(initialize_minicpm_model))
    
    # 清理未完成的会话（可选）
    # active_recordings.clear()

@app.on_event("shutdown")
async def shutdown_event():
    """服务关闭时的清理"""
    logger.info("Video Recording Server shutting down")
    
    # 保存未完成的会话信息（可选）
    if active_recordings:
        logger.warning(f"There are {len(active_recordings)} active recordings that may be incomplete")

# ===================== 截图相关端点 =====================

@app.post("/screenshot/start")
async def start_screenshot_session(session: RecordingSession):
    """
    开始截图会话
    前端在AI提问后调用
    """
    try:
        # 生成会话ID
        session_id = f"{session.interview_id}_{session.question_index}_{int(time.time())}"
        
        # 创建访谈专属目录
        interview_dir = SCREENSHOT_SAVE_DIR / session.interview_id
        interview_dir.mkdir(parents=True, exist_ok=True)
        
        # 记录会话信息
        active_screenshot_sessions[session_id] = {
            "session": session.dict(),
            "start_time": time.time(),
            "interview_dir": str(interview_dir),
            "screenshots": [],
            "status": "active"
        }
        
        logger.info(f"Started screenshot session: {session_id}")
        logger.info(f"Screenshots will be saved to: {interview_dir}")
        
        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "message": "Screenshot session started",
            "save_dir": str(interview_dir)
        })
        
    except Exception as e:
        logger.error(f"Failed to start screenshot session: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/screenshot/upload/{session_id}")
async def upload_screenshot(
    session_id: str,
    screenshot: UploadFile = File(...),
    timing: Optional[str] = Form(None),
    index: Optional[str] = Form(None),
    label: Optional[str] = Form(None)
):
    """
    接收并保存截图
    """
    try:
        if session_id not in active_screenshot_sessions:
            raise HTTPException(status_code=404, detail="Screenshot session not found")
        
        session_info = active_screenshot_sessions[session_id]
        
        if session_info["status"] != "active":
            raise HTTPException(status_code=400, detail="Session is not active")
        
        # 读取图片数据
        data = await screenshot.read()
        
        # 生成文件名
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        question_index = session_info["session"]["question_index"]
        
        if timing:
            filename = f"q{question_index}_{timing}s_{timestamp}.jpg"
        elif label:
            filename = f"q{question_index}_{label}_{timestamp}.jpg"
        else:
            filename = f"q{question_index}_{index or 'unknown'}_{timestamp}.jpg"
        
        # 保存文件
        file_path = Path(session_info["interview_dir"]) / filename
        async with aiofiles.open(file_path, 'wb') as f:
            await f.write(data)
        
        # 记录截图信息
        screenshot_info = {
            "filename": filename,
            "path": str(file_path),
            "timing": timing,
            "label": label,
            "index": index,
            "timestamp": datetime.now().isoformat(),
            "size": len(data)
        }
        session_info["screenshots"].append(screenshot_info)
        
        logger.info(f"Saved screenshot for session {session_id}: {filename}")
        
        return JSONResponse({
            "success": True,
            "message": "Screenshot saved",
            "filename": filename,
            "size": len(data)
        })
        
    except Exception as e:
        logger.error(f"Failed to upload screenshot: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/screenshot/stop/{session_id}")
async def stop_screenshot_session(session_id: str):
    """
    停止截图会话
    """
    try:
        if session_id not in active_screenshot_sessions:
            raise HTTPException(status_code=404, detail="Screenshot session not found")
        
        session_info = active_screenshot_sessions[session_id]
        
        # 更新状态
        session_info["status"] = "completed"
        session_info["end_time"] = time.time()
        session_info["duration"] = session_info["end_time"] - session_info["start_time"]
        
        # 生成元数据文件
        metadata_path = Path(session_info["interview_dir"]) / f"session_{session_id}.json"
        metadata = {
            "session_id": session_id,
            "interview_id": session_info["session"]["interview_id"],
            "question_index": session_info["session"]["question_index"],
            "start_time": datetime.fromtimestamp(session_info["start_time"]).isoformat(),
            "end_time": datetime.fromtimestamp(session_info["end_time"]).isoformat(),
            "duration": session_info["duration"],
            "screenshot_count": len(session_info["screenshots"]),
            "screenshots": session_info["screenshots"]
        }
        
        async with aiofiles.open(metadata_path, 'w') as f:
            await f.write(json.dumps(metadata, indent=2, ensure_ascii=False))
        
        # 从活动会话中移除
        completed_session = active_screenshot_sessions.pop(session_id)
        
        logger.info(f"Stopped screenshot session: {session_id}")
        logger.info(f"Total screenshots: {len(completed_session['screenshots'])}")
        
        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "duration": session_info["duration"],
            "screenshot_count": len(completed_session["screenshots"]),
            "metadata_path": str(metadata_path)
        })
        
    except Exception as e:
        logger.error(f"Failed to stop screenshot session: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/screenshot/analyze/{session_id}")
async def analyze_facial_expressions(session_id: str):
    """
    使用MiniCPM-o模型分析截图中的面部表情
    """
    try:
        # 检查模型是否已初始化
        if minicpm_model is None or minicpm_tokenizer is None:
            logger.warning("MiniCPM-o模型未初始化，正在初始化...")
            if not initialize_minicpm_model():
                raise HTTPException(status_code=500, detail="模型初始化失败")
        
        # 查找会话的截图目录
        interview_id = session_id.split('_')[0]
        interview_dir = SCREENSHOT_SAVE_DIR / interview_id
        
        if not interview_dir.exists():
            raise HTTPException(status_code=404, detail="Screenshot directory not found")
        
        # 查找元数据文件
        metadata_path = interview_dir / f"session_{session_id}.json"
        if not metadata_path.exists():
            raise HTTPException(status_code=404, detail="Session metadata not found")
        
        # 读取元数据
        with open(metadata_path, 'r') as f:
            metadata = json.load(f)
        
        # 获取所有截图文件路径
        screenshots = metadata.get("screenshots", [])
        if not screenshots:
            raise HTTPException(status_code=404, detail="No screenshots found for this session")
        
        # 加载图片
        images = []
        valid_screenshots = []
        for screenshot_info in screenshots:
            img_path = interview_dir / screenshot_info["filename"]
            if img_path.exists():
                try:
                    img = Image.open(img_path).convert('RGB')
                    images.append(img)
                    valid_screenshots.append(screenshot_info)
                    logger.info(f"Loaded screenshot: {screenshot_info['filename']}")
                except Exception as e:
                    logger.error(f"Failed to load image {img_path}: {e}")
        
        if not images:
            raise HTTPException(status_code=404, detail="No valid images found")
        
        logger.info(f"分析 {len(images)} 张截图中的面部表情...")
        
        # 构建分析提示词
        analysis_prompt = """请仔细观察这些图片中人物的面部表情，这些图片是按时间顺序拍摄的（间隔约1秒）。
        请分析：
        1. 整体情绪状态（如：紧张、困惑、自信、焦虑等）
        2. 具体的面部特征（如：眉头紧皱、微笑、眼神游离、专注凝视等）
        
        请用简洁的语言（3-4句话）描述你的观察结果。"""
        
        # 构建消息格式
        msgs = [{'role': 'user', 'content': images + [analysis_prompt]}]
        
        # 调用模型进行分析
        try:
            result = minicpm_model.chat(
                msgs=msgs,
                tokenizer=minicpm_tokenizer,
                sampling=True,
                temperature=0.7,
                max_new_tokens=512
            )
            
            logger.info(f"表情分析完成: {result[:100]}...")
            
            # 返回分析结果
            return JSONResponse({
                "success": True,
                "session_id": session_id,
                "screenshot_count": len(images),
                "analysis": result,
                "screenshots_analyzed": [s["filename"] for s in valid_screenshots]
            })
            
        except Exception as e:
            logger.error(f"模型分析失败: {e}")
            raise HTTPException(status_code=500, detail=f"模型分析失败: {str(e)}")
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to analyze facial expressions: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/screenshots/{interview_id}")
async def list_interview_screenshots(interview_id: str):
    """列出某个访谈的所有截图"""
    interview_dir = SCREENSHOT_SAVE_DIR / interview_id
    
    if not interview_dir.exists():
        return JSONResponse({
            "success": False,
            "message": "No screenshots found for this interview"
        }, status_code=404)
    
    screenshots = []
    # 支持多种图片格式
    image_files = list(interview_dir.glob("*.jpg")) + list(interview_dir.glob("*.png"))
    
    for image_file in image_files:
        # 读取对应的元数据文件（如果存在）
        metadata = {}
        session_files = list(interview_dir.glob("session_*.json"))
        
        # 查找包含此图片的会话元数据
        for session_file in session_files:
            with open(session_file, 'r') as f:
                session_data = json.load(f)
                for screenshot in session_data.get("screenshots", []):
                    if screenshot["filename"] == image_file.name:
                        metadata = screenshot
                        break
                if metadata:
                    break
        
        screenshots.append({
            "filename": image_file.name,
            "path": str(image_file),
            "size": image_file.stat().st_size,
            "created": datetime.fromtimestamp(image_file.stat().st_ctime).isoformat(),
            "metadata": metadata
        })
    
    return JSONResponse({
        "success": True,
        "interview_id": interview_id,
        "screenshots": sorted(screenshots, key=lambda x: x["created"])
    })

@app.get("/screenshots/{interview_id}/{filename}")
async def get_screenshot(interview_id: str, filename: str):
    """下载指定的截图文件"""
    screenshot_path = SCREENSHOT_SAVE_DIR / interview_id / filename
    
    if not screenshot_path.exists():
        raise HTTPException(status_code=404, detail="Screenshot not found")
    
    return FileResponse(
        path=screenshot_path,
        media_type="image/jpeg",
        filename=filename
    )

@app.delete("/screenshots/{interview_id}")
async def delete_interview_screenshots(interview_id: str):
    """删除某个访谈的所有截图"""
    interview_dir = SCREENSHOT_SAVE_DIR / interview_id
    
    if not interview_dir.exists():
        return JSONResponse({
            "success": False,
            "message": "No screenshots found for this interview"
        }, status_code=404)
    
    try:
        # 删除所有文件
        for file in interview_dir.iterdir():
            file.unlink()
        
        # 删除目录
        interview_dir.rmdir()
        
        logger.info(f"Deleted all screenshots for interview: {interview_id}")
        
        return JSONResponse({
            "success": True,
            "message": f"All screenshots for interview {interview_id} have been deleted"
        })
        
    except Exception as e:
        logger.error(f"Failed to delete screenshots: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    # 运行服务器
    uvicorn.run(
        app,
        host="0.0.0.0",  # 监听所有网络接口
        port=8002,
        log_level="info",
        access_log=True
    )