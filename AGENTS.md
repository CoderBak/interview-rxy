# Repository Guidelines

## Project Structure & Module Organization

This repository contains an AI interview system with separate frontend, backend, and helper services. `frontend/` is a Vue 3 app; application code lives in `frontend/src/`, with views in `src/views/`, reusable UI in `src/components/`, routing in `src/router/`, Vuex state in `src/store/`, and static files in `frontend/public/`. `backend/` is an Express/Mongoose API; routes are in `backend/routes/` and top-level route files, service logic is in `backend/services/`, helpers are in `backend/utils/`, and configuration loading is in `backend/config/`. `shared/` holds cross-process configuration and API helpers. Root scripts manage app startup, shutdown, video, and TTS services.

## Build, Test, and Development Commands

- `./start_app.sh --development`: starts the local backend and Vue dev server.
- `./stop_app.sh`: stops processes started by the app scripts.
- `cd backend && npm install && npm run dev`: installs backend dependencies and runs Express with `nodemon`.
- `cd backend && npm start`: runs the backend with plain Node.
- `cd frontend && npm install && npm run serve`: runs the Vue dev server.
- `cd frontend && npm run build`: builds production assets into `frontend/dist/`.
- `cd frontend && npm run lint`: runs ESLint for Vue/JavaScript files.

## Coding Style & Naming Conventions

Use JavaScript for application code and CommonJS in the backend. Follow the existing two-space indentation style. Name Vue components and views in PascalCase, for example `VoiceMode.vue` and `CreateTopic.vue`. Name services and utilities in camelCase, such as `interviewService.js` or `errorHandler.js`. Keep route handlers thin; place business logic in services and shared response/error handling in `backend/utils/`.

## Testing Guidelines

No automated test suite is currently committed. For changes, run `npm run lint` in `frontend/` and manually exercise affected flows through the app. If adding tests, colocate them near the feature or use a clear `tests/` directory, name files `*.test.js`, and document any new test command in the relevant `package.json`.

## Commit & Pull Request Guidelines

Git history currently contains only a broad initial commit, so use concise imperative messages such as `Add interview retry handling` or `Fix TTS status response`. Pull requests should include a summary, validation steps, linked issue or task context, and screenshots or recordings for visible frontend changes.

## Security & Configuration Tips

Do not commit secrets. Copy `backend/.env.example` or root `.env.example` for local configuration, and keep real `.env` files untracked. Confirm MongoDB, optional Redis, AI API keys, TTS service URL, and CORS origins before running production scripts.
