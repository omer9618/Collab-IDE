// Scratch probe: how does Y.decodeUpdate represent parents for incremental chat pushes and mid-text edits?
const Y = require('yjs');

const room = 'r1';
const server = new Y.Doc();
const client = new Y.Doc();
client.on('update', (u) => Y.applyUpdate(server, u));

const captured = [];
const cap = (fn) => {
  const h = (u) => captured.push(u);
  client.on('update', h);
  fn();
  client.off('update', h);
  return captured.pop();
};

const describe = (label, u) => {
  const d = Y.decodeUpdate(u);
  console.log(label, JSON.stringify({
    structs: d.structs.map((s) => ({
      ctor: s.constructor.name,
      parent: s.parent && typeof s.parent === 'object' ? { id: s.parent } : s.parent,
      parentSub: s.parentSub,
      origin: s.origin,
      rightOrigin: s.rightOrigin,
      content: s.content && s.content.constructor.name,
      arr: s.content && s.content.arr,
    })),
    ds: [...d.ds.clients.entries()].map(([c, r]) => [c, r.map((x) => [x.clock, x.len])]),
  }));
};

describe('first text insert', cap(() => client.getText(`${room}:main.js`).insert(0, 'hello')));
describe('mid text insert ', cap(() => client.getText(`${room}:main.js`).insert(2, 'XX')));
describe('text delete     ', cap(() => client.getText(`${room}:main.js`).delete(0, 1)));
describe('first chat push ', cap(() => client.getArray(`${room}:chat`).push([{ userId: 'u1', text: 'hi' }])));
describe('second chat push', cap(() => client.getArray(`${room}:chat`).push([{ userId: 'u1', text: 'yo' }])));

console.log('exports getItem:', typeof Y.getItem, 'findRootTypeKey:', typeof Y.findRootTypeKey, 'yjs version:', require('yjs/package.json').version);
