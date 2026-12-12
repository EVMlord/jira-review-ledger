import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewQueue} from './queue.mjs';

const tickets = [
  {id:'SUP-101',status:'open',createdAt:'2026-12-01T09:00:00Z',subject:'Delayed export'},
  {id:'SUP-102',status:'closed',createdAt:'2026-12-12T10:00:00Z',subject:'Resolved sign-in issue'},
  {id:'SUP-103',status:'open',createdAt:'2026-12-12T08:00:00Z',subject:'New customer escalation'},
  {id:'SUP-104',status:'open',createdAt:'2026-12-11T12:00:00Z',subject:'Webhook retries'},
];

test('a new escalation retains its source position under the original criterion', () => {
  assert.deepEqual(reviewQueue(tickets).map(t => t.id), ['SUP-101','SUP-103','SUP-104']);
});
test('closed tickets never enter the review queue', () => {
  assert.ok(reviewQueue(tickets).every(t => t.status === 'open'));
});
test('queue creation preserves the source and handles an empty queue', () => {
  const before = structuredClone(tickets);
  reviewQueue(tickets);
  assert.deepEqual(tickets, before);
  assert.deepEqual(reviewQueue([]), []);
});
test('equal instants retain source order under the original criterion', () => {
  const input = [
    {id:'SUP-2',status:'open',createdAt:'2026-12-12T09:00:00+01:00'},
    {id:'SUP-1',status:'open',createdAt:'2026-12-12T08:00:00Z'},
  ];
  assert.deepEqual(reviewQueue(input).map(t => t.id), ['SUP-2','SUP-1']);
});
