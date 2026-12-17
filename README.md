# SAVE ABA HAYFORD! — MongoDB Backend

Lightweight Express + MongoDB Atlas API so you can upload, edit, and delete questions anytime from your phone, while Aba's phone automatically syncs them and caches them offline.

## Setup

1. Create a free MongoDB Atlas cluster and copy your connection string.
2. Copy `.env.example` to `.env` and fill in:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CREATOR_USERNAME`
   - `CREATOR_PASSWORD`
3. Install & run:
   ```bash
   npm install
   npm start
   ```
4. Deploy to any Node host (Render, Railway, Fly.io, etc.) and paste the server URL into **Question Studio → Backend Sync URL** (or set `EXPO_PUBLIC_API_URL` in the Expo app).
