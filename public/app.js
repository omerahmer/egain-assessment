const messagesEl = document.getElementById('messages');
const composerEl = document.getElementById('composer');
const inputEl = document.getElementById('input');
const modeEl = document.getElementById('mode');
const descriptionEl = document.getElementById('guide-description');
const repliesEl = document.getElementById('quick-replies');
const preferencesEl = document.getElementById('preference-summary');
const restartEl = document.getElementById('restart');

const sessionId = crypto.randomUUID();
let done = false;
let busy = false;

function addMessage(text, sender) {
  const row = document.createElement('div');
  row.className = `message-row ${sender}`;

  if (sender === 'bot') {
    const avatar = document.createElement('span');
    avatar.className = 'message-avatar';
    avatar.textContent = 'P';
    avatar.setAttribute('aria-hidden', 'true');
    row.appendChild(avatar);
  }

  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.textContent = text;
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  scrollToLatest();
}

function addBotMessages(messages = []) {
  messages.forEach((message) => addMessage(message, 'bot'));
}

function showTyping() {
  const row = document.createElement('div');
  row.className = 'message-row bot typing';
  row.id = 'typing';
  row.innerHTML = `
    <span class="message-avatar" aria-hidden="true">P</span>
    <div class="message-bubble" aria-label="Assistant is typing">
      <span></span><span></span><span></span>
    </div>
  `;
  messagesEl.appendChild(row);
  scrollToLatest();
}

function hideTyping() {
  document.getElementById('typing')?.remove();
}

function renderPreferences(preferences = []) {
  preferencesEl.replaceChildren();
  if (preferences.length === 0) return;

  const label = document.createElement('span');
  label.className = 'summary-label';
  label.textContent = 'Your preferences';
  preferencesEl.appendChild(label);

  preferences.forEach((preference) => {
    const chip = document.createElement('span');
    chip.className = 'preference-chip';
    chip.textContent = preference;
    preferencesEl.appendChild(chip);
  });
}

function renderProducts(products = []) {
  if (products.length === 0) return;

  const list = document.createElement('div');
  list.className = 'product-list';

  products.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'product-card';

    const top = document.createElement('div');
    top.className = 'product-top';

    const heading = document.createElement('div');
    const family = document.createElement('span');
    family.className = 'product-family';
    family.textContent = product.family;
    const name = document.createElement('h3');
    name.textContent = product.name;
    heading.append(family, name);

    const price = document.createElement('strong');
    price.className = 'product-price';
    price.textContent = `$${product.price.toLocaleString()}`;
    top.append(heading, price);

    const reasons = document.createElement('ul');
    reasons.className = 'reason-list';
    product.reasons.forEach((reason) => {
      const item = document.createElement('li');
      item.textContent = reason;
      reasons.appendChild(item);
    });

    const specs = document.createElement('dl');
    specs.className = 'spec-grid';
    [
      ['Chip', product.specs.chip],
      ['Memory', product.specs.memory],
      ['Storage', product.specs.storage],
      ['Battery', product.specs.battery],
    ].forEach(([label, value]) => {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      item.append(term, detail);
      specs.appendChild(item);
    });

    card.append(top, reasons, specs);

    list.appendChild(card);
  });

  messagesEl.appendChild(list);
  scrollToLatest();
}

function renderQuickReplies(replies = []) {
  repliesEl.replaceChildren();
  replies.forEach(({ label, value }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => send(value));
    repliesEl.appendChild(button);
  });
}

function setMode(parser) {
  const openAI = parser === 'openai';
  modeEl.textContent = openAI ? 'OpenAI parser' : 'Guided mode';
  modeEl.className = `mode ${openAI ? 'openai' : 'guided'}`;
  document.body.classList.toggle('guided-mode', !openAI);
  descriptionEl.textContent = openAI
    ? 'Describe what you need and find matches from a 25-product catalog.'
    : 'Use the guided choices to find matching products.';
  inputEl.placeholder = openAI
    ? 'Describe what you need'
    : 'Use a choice or enter your budget';
}

function setBusy(nextBusy) {
  busy = nextBusy;
  inputEl.disabled = nextBusy || done;
  composerEl.querySelector('button').disabled = nextBusy || done;
}

function scrollToLatest() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function post(body) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, ...body }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function send(text) {
  const message = text.trim();
  if (!message || done || busy) return;

  inputEl.value = '';
  addMessage(message, 'user');
  renderQuickReplies();
  setBusy(true);
  showTyping();

  try {
    const data = await post({ message });
    hideTyping();
    addBotMessages(data.messages);
    renderProducts(data.products);
    renderPreferences(data.preferenceSummary);
    renderQuickReplies(data.quickReplies);
    setMode(data.parser);
    done = data.done;
    setBusy(false);
    if (!done) inputEl.focus();
  } catch {
    hideTyping();
    addMessage('I could not connect. Please try again.', 'bot');
    setBusy(false);
  }
}

async function startConversation() {
  done = false;
  messagesEl.replaceChildren();
  renderQuickReplies();
  renderPreferences();
  setBusy(true);

  try {
    const data = await post({ init: true });
    addBotMessages(data.messages);
    renderQuickReplies(data.quickReplies);
    setMode(data.parser);
  } catch {
    addMessage('I could not start the conversation. Please refresh the page.', 'bot');
  } finally {
    setBusy(false);
    inputEl.focus();
  }
}

composerEl.addEventListener('submit', (event) => {
  event.preventDefault();
  send(inputEl.value);
});

restartEl.addEventListener('click', startConversation);
startConversation();
