import 'dotenv/config';
import express from 'express';

import {
  advance,
  createChatState,
  GREETING,
  initialQuickReplies,
} from './src/fsm.js';
import { parseInput, usingOpenAI } from './src/input.js';

const app = express();

app.use(express.json());
app.use(express.static('public'));

app.post('/api/chat', async (req, res) => {
  try {
    const { chat: savedChat, message, init } = req.body ?? {};

    if (init) {
      const chat = createChatState();
      return res.json({
        messages: GREETING,
        quickReplies: initialQuickReplies(),
        preferenceSummary: [],
        chat,
        done: false,
        parser: usingOpenAI() ? 'openai' : 'guided',
      });
    }

    if (typeof message !== 'string' || !message.trim()) {
      // Reject empty requests because the chatbot has nothing to process.
      return res.status(400).json({ error: 'message is required' });
    }

    const chat = createChatState(savedChat);
    const parsedInput = await parseInput(
      chat.state,
      message.slice(0, 1000),
      { preferences: chat.preferences },
    );
    const result = advance(chat, parsedInput);

    res.json({
      ...result,
      chat,
      parser: parsedInput.source,
    });
  } catch {
    // Return one safe message if an unexpected server error occurs.
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`eGain Product Guide: http://localhost:${PORT}`);
});
