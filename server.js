import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';

import { CATALOG } from './src/catalog.js';
import {
  advance,
  createSession,
  GREETING,
  initialQuickReplies,
  isDone,
} from './src/fsm.js';
import { parseInput, usingOpenAI } from './src/input.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const sessions = new Map();

app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    openAIConfigured: usingOpenAI(),
    catalogSize: CATALOG.length,
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId, message, init } = req.body ?? {};
    if (typeof sessionId !== 'string' || !sessionId.trim()) {
      return res.status(400).json({ error: 'sessionId is required' });
    }

    if (init || !sessions.has(sessionId)) {
      const session = createSession();
      sessions.set(sessionId, session);
      return res.json({
        messages: GREETING,
        state: session.state,
        quickReplies: initialQuickReplies(),
        preferenceSummary: [],
        done: false,
        parser: usingOpenAI() ? 'openai' : 'guided',
      });
    }

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const session = sessions.get(sessionId);
    const parsedInput = await parseInput(
      session.state,
      message.slice(0, 1000),
      {
        preferences: session.preferences,
        safetyIdentifier: sessionId,
      },
    );
    const result = advance(session, parsedInput);

    res.json({
      ...result,
      state: session.state,
      intent: parsedInput.intent,
      parser: parsedInput.source,
      done: isDone(session.state),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT);

server.on('listening', () => {
  console.log(`eGain Product Guide: http://localhost:${PORT}`);
  console.log(usingOpenAI() ? 'OpenAI parser enabled.' : 'Guided mode enabled.');
});

server.on('error', (error) => {
  console.error(`Could not start the server: ${error.message}`);
  process.exitCode = 1;
});
