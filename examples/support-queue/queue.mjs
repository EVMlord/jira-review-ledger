// A release example: show the newest open customer escalations first.
export function reviewQueue(tickets) {
  return tickets.filter(ticket => ticket.status === 'open')
    .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
}
