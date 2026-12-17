import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import jwt from 'jsonwebtoken';
import { MongoClient } from 'mongodb';
import dns from 'node:dns';

// Fix Windows Node.js c-ares SRV lookup ECONNREFUSED for mongodb+srv://
dns.setServers(['8.8.8.8', '1.1.1.1']);

const PORT = Number(process.env.PORT || 4000);
const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || 'save_aba_hayford';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
const CREATOR_USERNAME = process.env.CREATOR_USERNAME || 'jeffrey';
const CREATOR_PASSWORD = process.env.CREATOR_PASSWORD || 'admin1234';

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI in server/.env');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const client = new MongoClient(MONGODB_URI);
let questionsCol;
let puzzlesCol;

function requireCreatorAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Missing creator token' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.creator = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'save-aba-hayford-api' });
});

app.post('/api/auth/login', (req, res) => {
  const { username, passcode } = req.body || {};
  if (
    typeof username !== 'string' ||
    typeof passcode !== 'string' ||
    username.trim().toLowerCase() !== CREATOR_USERNAME.toLowerCase() ||
    passcode !== CREATOR_PASSWORD
  ) {
    return res.status(401).json({ error: 'Invalid creator credentials' });
  }

  const token = jwt.sign({ role: 'creator', username: CREATOR_USERNAME }, JWT_SECRET, {
    expiresIn: '30d',
  });
  return res.json({ token, username: CREATOR_USERNAME });
});

app.get('/api/questions', async (_req, res) => {
  try {
    const items = await questionsCol
      .find({}, { projection: { _id: 0 } })
      .sort({ updatedAt: -1 })
      .toArray();
    return res.json({ questions: items });
  } catch (err) {
    console.error('GET /api/questions failed:', err);
    return res.status(500).json({ error: 'Failed to fetch questions' });
  }
});

app.post('/api/questions', async (req, res) => {
  try {
    const question = req.body?.question;
    if (!question || !question.id || !question.text || !Array.isArray(question.options)) {
      return res.status(400).json({ error: 'Invalid question payload' });
    }

    const doc = {
      ...question,
      updatedAt: Date.now(),
    };

    await questionsCol.updateOne(
      { id: question.id },
      { $set: doc },
      { upsert: true }
    );

    return res.json({ question: doc });
  } catch (err) {
    console.error('POST /api/questions failed:', err);
    return res.status(500).json({ error: 'Failed to save question' });
  }
});

app.post('/api/questions/bulk', async (req, res) => {
  try {
    const incoming = req.body?.questions;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return res.status(400).json({ error: 'Expected non-empty questions array' });
    }

    const now = Date.now();
    const ops = incoming
      .filter((q) => q && q.id && q.text && Array.isArray(q.options))
      .map((q) => ({
        updateOne: {
          filter: { id: q.id },
          update: { $set: { ...q, updatedAt: now } },
          upsert: true,
        },
      }));

    if (ops.length === 0) {
      return res.status(400).json({ error: 'No valid questions in payload' });
    }

    await questionsCol.bulkWrite(ops);
    return res.json({ importedCount: ops.length });
  } catch (err) {
    console.error('POST /api/questions/bulk failed:', err);
    return res.status(500).json({ error: 'Bulk upload failed' });
  }
});

app.delete('/api/questions/:id', async (req, res) => {
  try {
    await questionsCol.deleteOne({ id: req.params.id });
    return res.json({ deletedId: req.params.id });
  } catch (err) {
    console.error('DELETE /api/questions failed:', err);
    return res.status(500).json({ error: 'Failed to delete question' });
  }
});

app.get('/api/puzzles', async (_req, res) => {
  try {
    const items = await puzzlesCol
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    return res.json({ puzzles: items });
  } catch (err) {
    console.error('GET /api/puzzles failed:', err);
    return res.status(500).json({ error: 'Failed to fetch puzzles' });
  }
});

app.post('/api/puzzles', async (req, res) => {
  try {
    const puzzle = req.body?.puzzle;
    if (!puzzle || !puzzle.id || !puzzle.imageUri) {
      return res.status(400).json({ error: 'Invalid puzzle payload' });
    }
    const doc = {
      ...puzzle,
      updatedAt: Date.now(),
    };
    await puzzlesCol.updateOne({ id: puzzle.id }, { $set: doc }, { upsert: true });
    return res.json({ puzzle: doc });
  } catch (err) {
    console.error('POST /api/puzzles failed:', err);
    return res.status(500).json({ error: 'Failed to save puzzle' });
  }
});

app.delete('/api/puzzles/:id', async (req, res) => {
  try {
    await puzzlesCol.deleteOne({ id: req.params.id });
    return res.json({ deletedId: req.params.id });
  } catch (err) {
    console.error('DELETE /api/puzzles failed:', err);
    return res.status(500).json({ error: 'Failed to delete puzzle' });
  }
});

async function start() {
  await client.connect();
  const db = client.db(MONGODB_DB);
  questionsCol = db.collection('questions');
  puzzlesCol = db.collection('puzzles');
  await questionsCol.createIndex({ id: 1 }, { unique: true });
  await puzzlesCol.createIndex({ id: 1 }, { unique: true });

  app.listen(PORT, () => {
    console.log(`SAVE ABA HAYFORD API listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
