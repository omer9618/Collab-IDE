/**
 * @file scripts/seed_demo_accounts.js
 * @description Idempotently seeds verified Collide demo user accounts and shared
 * multi-file workspaces into MongoDB for local testing and demonstrations.
 *
 * Usage: node scripts/seed_demo_accounts.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Room = require('../models/Room');

const DEMO_USERS = [
  {
    email: 'omer@collide.dev',
    password: 'Collide@2026!',
    displayName: 'Omer Farooq',
    avatarColor: '#38BDF8',
    theme: 'vs-dark',
    roleSummary: 'Owner (Dark theme)',
  },
  {
    email: 'hamza@collide.dev',
    password: 'Collide@2026!',
    displayName: 'Hamza Tariq',
    avatarColor: '#A78BFA',
    theme: 'vs-dark',
    roleSummary: 'Room Leader (Dark theme)',
  },
  {
    email: 'sara@collide.dev',
    password: 'Collide@2026!',
    displayName: 'Sara Malik',
    avatarColor: '#34D399',
    theme: 'light',
    roleSummary: 'Editor (Light theme)',
  },
  {
    email: 'alex@collide.dev',
    password: 'Collide@2026!',
    displayName: 'Alex Rivera',
    avatarColor: '#FB923C',
    theme: 'vs-dark',
    roleSummary: 'Viewer (Dark theme)',
  },
];

async function seed() {
  await connectDB();

  const userByEmail = {};

  for (const spec of DEMO_USERS) {
    let user = await User.findByEmail(spec.email);
    if (user) {
      user.displayName = spec.displayName;
      user.avatarColor = spec.avatarColor;
      user.theme = spec.theme;
      user.isVerified = true;
      user.verificationToken = undefined;
      user.loginAttempts = 0;
      user.lockUntil = undefined;
      user.password = spec.password;
      await user.save();
      console.log(`Updated demo user: ${spec.email}`);
    } else {
      user = new User({
        email: spec.email,
        password: spec.password,
        displayName: spec.displayName,
        avatarColor: spec.avatarColor,
        theme: spec.theme,
        isVerified: true,
      });
      await user.save();
      console.log(`Created demo user: ${spec.email}`);
    }

    const passwordOk = await user.comparePassword(spec.password);
    if (!passwordOk) {
      throw new Error(`Password verification failed for ${spec.email}`);
    }
    userByEmail[spec.email] = user;
  }

  const omer = userByEmail['omer@collide.dev'];
  const hamza = userByEmail['hamza@collide.dev'];
  const sara = userByEmail['sara@collide.dev'];
  const alex = userByEmail['alex@collide.dev'];

  const DEMO_ROOMS = [
    {
      uuid: '11111111-2222-4333-8444-555555555501',
      name: 'checkout-service',
      owner: omer._id,
      participants: [
        { user: omer._id, role: 'Owner' },
        { user: hamza._id, role: 'Room Leader' },
        { user: sara._id, role: 'Editor' },
        { user: alex._id, role: 'Viewer' },
      ],
      files: [
        {
          name: 'src/server.js',
          content: `// Collide workspace: checkout-service
const { calculateTotal } = require('./orders');

const cart = [
  { item: 'Pro Workspace', price: 24, qty: 2 },
  { item: 'Cloud Runtime Pack', price: 15, qty: 1 },
];

console.log('Order total: $' + calculateTotal(cart));
`,
        },
        {
          name: 'src/orders.js',
          content: `function calculateTotal(items) {
  return items.reduce((sum, entry) => sum + entry.price * entry.qty, 0);
}

module.exports = { calculateTotal };
`,
        },
        {
          name: 'README.md',
          content: `# checkout-service\n\nShared backend workspace with Owner, Room Leader, Editor, and Viewer roles.\n`,
        },
      ],
    },
    {
      uuid: '11111111-2222-4333-8444-555555555502',
      name: 'ml-pipeline',
      owner: omer._id,
      participants: [
        { user: omer._id, role: 'Owner' },
        { user: hamza._id, role: 'Editor' },
        { user: sara._id, role: 'Editor' },
      ],
      files: [
        {
          name: 'main.py',
          content: `# Collide workspace: ml-pipeline
from statistics import mean

scores = [0.91, 0.94, 0.89, 0.96, 0.93]
print(f"Average accuracy: {mean(scores):.2%}")
`,
        },
        {
          name: 'README.md',
          content: `# ml-pipeline\n\nCollaborative Python workspace for experiment scripts.\n`,
        },
      ],
    },
    {
      uuid: '11111111-2222-4333-8444-555555555503',
      name: 'web-preview-lab',
      owner: hamza._id,
      participants: [
        { user: hamza._id, role: 'Owner' },
        { user: omer._id, role: 'Editor' },
        { user: sara._id, role: 'Editor' },
        { user: alex._id, role: 'Viewer' },
      ],
      files: [
        {
          name: 'index.html',
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Collide Preview</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #04040a;
      color: #f1f4ff;
      font-family: system-ui, sans-serif;
    }
    .panel {
      padding: 2rem 2.5rem;
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: #0b0d16;
      text-align: center;
    }
    button {
      margin-top: 1rem;
      padding: 0.6rem 1.25rem;
      border: 0;
      border-radius: 999px;
      background: #e6ff55;
      color: #050608;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="panel">
    <h1>Collide Live Preview</h1>
    <p>Edit this HTML file and press Run to preview changes.</p>
    <button onclick="document.querySelector('h1').textContent = 'Updated live!'">Test interaction</button>
  </div>
</body>
</html>
`,
        },
        {
          name: 'README.md',
          content: `# web-preview-lab\n\nHTML/CSS browser preview workspace.\n`,
        },
      ],
    },
  ];

  for (const roomSpec of DEMO_ROOMS) {
    const existing = await Room.findOne({ uuid: roomSpec.uuid });
    if (existing) {
      existing.name = roomSpec.name;
      existing.owner = roomSpec.owner;
      existing.participants = roomSpec.participants;
      existing.files = roomSpec.files;
      existing.isClosed = false;
      existing.lastActiveAt = new Date();
      await existing.save();
      console.log(`Updated demo workspace: ${roomSpec.name} (${roomSpec.uuid})`);
    } else {
      const room = new Room({
        ...roomSpec,
        lastActiveAt: new Date(),
      });
      await room.save();
      console.log(`Created demo workspace: ${roomSpec.name} (${roomSpec.uuid})`);
    }
  }

  console.log('\nSeeding complete and all account passwords verified.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
