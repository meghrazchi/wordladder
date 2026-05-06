# Frontend (React + Vite + MUI)

Frontend web app for Word Ladder study, quiz, and AI conversation flows.

## Setup
```bash
npm install
npm run dev
```

Default dev URL: `http://localhost:5173`

## Environment Variables
- `VITE_API_URL` (backend base URL, example: `http://localhost:4000`)
- `VITE_API_BASE` (optional explicit API base)
- `VITE_API_KEY` (default local key for backend guard)
- `VITE_GOOGLE_CLIENT_ID` (optional Google sign-in)

## Main Feature Areas
- Study cards and review actions
- Semantic vocabulary search in Study section (meaning-based lookup with hybrid results)
- Quiz section (level/mode, daily caps, results)
- AI Conversation Practice section:
  - scenario selection
  - session history
  - chat messages
  - session close state
- AI Writing Reviewer section:
  - text input and submit
  - inline correction hints with replacement tooltips
  - corrected text output
  - score, detected language, points, and review history

## Build and Test
```bash
npm run build
npm run test
```
