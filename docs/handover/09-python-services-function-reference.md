# Python 服务函数索引

本文件说明两个独立 FastAPI 服务的模型、函数和接口。

## `higgs_tts_server.py`

### 数据模型

| 类 | 作用 |
| --- | --- |
| `TTSRequest` | 普通 TTS 请求体，包含 `text`、`style_key`、temperature、top_p、top_k、max_new_tokens、use_cache。 |
| `VoiceCloneRequest` | 音色克隆请求体，包含 `text`、`voice_id` 和 Higgs-Audio 生成参数。 |
| `BatchTTSRequest` | 批量 TTS 请求体，包含 `texts` 和基础采样参数。 |

### 函数和接口

| 函数/接口 | 作用 |
| --- | --- |
| `verify_token(credentials)` | 校验 Bearer token 是否等于 `TTS_API_KEY`。 |
| `load_higgs_model()` | 懒加载 Higgs-Audio serve engine 和 audio tokenizer，自动选择 CUDA 或 CPU。 |
| `lifespan(app)` | FastAPI 生命周期函数，启动时加载模型，关闭时记录日志。 |
| `GET /health -> health_check()` | 返回模型加载、GPU 可用性、显存和服务版本。 |
| `GET /tts/voices -> get_voices()` | 返回可用预定义音色和风格化语音列表。 |
| `POST /tts/generate -> generate_speech()` | 根据文本和风格提示生成 WAV 音频，返回音频字节和生成耗时 header。 |
| `POST /tts/generate-with-voice -> generate_with_voice()` | 读取参考音频和转录文本，通过 Higgs 音色克隆生成 WAV。 |
| `POST /tts/generate-stream -> generate_speech_stream()` | 实验性流式接口；当前实际先完整生成再分块返回。 |
| `POST /tts/batch -> batch_generate_speech()` | 批量生成语音并以 base64 返回每条音频。 |
| `GET /tts/status -> get_status()` | 返回模型、GPU、支持风格、最大文本长度和音频格式信息。 |
| `if __name__ == "__main__"` | 解析 host、port、workers、模型路径、tokenizer 路径并启动 uvicorn。 |

### 关键全局配置

| 变量 | 作用 |
| --- | --- |
| `AVAILABLE_VOICES` | 预定义 16 个音色 ID 和展示信息。 |
| `STYLE_PROMPTS` | `friendly/professional/inspiring/casual` 风格的场景提示和采样参数。 |
| `VOICE_PROMPTS_DIR` | Higgs voice prompt 文件目录，默认 `examples/voice_prompts`。 |
| `MODEL_PATH` / `AUDIO_TOKENIZER_PATH` | Higgs 模型和 tokenizer 路径，支持环境变量或命令行覆盖。 |
| `model_lock` | 串行化模型生成请求，避免 GPU 推理并发冲突。 |

## `video_server.py`

### 数据模型

| 类 | 作用 |
| --- | --- |
| `RecordingSession` | 录制/截图会话请求体，包含 `interview_id`、`question_index`、可选 `user_id` 和 `timestamp`。 |
| `RecordingStatus` | 返回录制状态，包含是否录制中、会话 ID、开始时间、时长和文件路径。 |

### 模型初始化

| 函数 | 作用 |
| --- | --- |
| `initialize_minicpm_model()` | 加载 MiniCPM-o 模型和 tokenizer，只启用视觉能力，用于多张截图表情分析。当前模型路径硬编码。 |

### 健康和生命周期

| 接口/函数 | 作用 |
| --- | --- |
| `GET / -> root()` | 简单健康信息，返回服务名、端口和活跃录制数。 |
| `GET /health -> health_check()` | 返回视频/截图目录是否存在、是否可写和活跃会话数量。 |
| `startup_event()` | 启动时创建目录，并异步初始化 MiniCPM-o。 |
| `shutdown_event()` | 关闭时记录仍未完成的录制会话。 |

### 视频录制接口

| 接口 | 作用 |
| --- | --- |
| `POST /recording/start -> start_recording()` | 创建录制会话和访谈目录，返回 session_id 和视频路径。 |
| `POST /recording/chunk/{session_id} -> upload_chunk()` | 接收视频 chunk，追加写入文件。支持 mp4/webm 后缀。 |
| `POST /recording/stop/{session_id} -> stop_recording()` | 写入剩余 chunk，生成 metadata JSON，返回时长、路径和文件大小。 |
| `WebSocket /recording/stream/{session_id} -> websocket_stream()` | 通过 WebSocket 接收二进制视频流并实时写入。 |
| `GET /recording/status/{session_id} -> get_recording_status()` | 返回录制是否进行中、时长和文件路径。 |
| `GET /videos/{interview_id} -> list_interview_videos()` | 列出某访谈目录下所有 mp4/webm 和 metadata。 |
| `GET /videos/{interview_id}/{filename} -> get_video()` | 下载指定视频文件。 |
| `DELETE /videos/{interview_id} -> delete_interview_videos()` | 删除某访谈的全部视频和元数据。 |

### 截图和表情分析接口

| 接口 | 作用 |
| --- | --- |
| `POST /screenshot/start -> start_screenshot_session()` | 创建截图会话和访谈截图目录。 |
| `POST /screenshot/upload/{session_id} -> upload_screenshot()` | 接收 JPEG/PNG 截图，按时间点或标签保存，并记录到会话内存状态。 |
| `POST /screenshot/stop/{session_id} -> stop_screenshot_session()` | 结束截图会话，生成 `session_*.json` 元数据。 |
| `POST /screenshot/analyze/{session_id} -> analyze_facial_expressions()` | 读取会话截图，调用 MiniCPM-o 分析整体情绪和面部特征。 |
| `GET /screenshots/{interview_id} -> list_interview_screenshots()` | 列出某访谈所有截图，并从 session metadata 中补充信息。 |
| `GET /screenshots/{interview_id}/{filename} -> get_screenshot()` | 下载指定截图。 |
| `DELETE /screenshots/{interview_id} -> delete_interview_screenshots()` | 删除某访谈的全部截图和元数据。 |

### 关键全局状态

| 变量 | 作用 |
| --- | --- |
| `VIDEO_SAVE_DIR` | 视频保存目录，默认 `videos/`。 |
| `SCREENSHOT_SAVE_DIR` | 截图保存目录，默认 `screenshots/`。 |
| `active_recordings` | 内存中的活跃视频录制会话。 |
| `active_screenshot_sessions` | 内存中的活跃截图会话。 |
| `minicpm_model` / `minicpm_tokenizer` | 全局 MiniCPM-o 推理对象。 |

