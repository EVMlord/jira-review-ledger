// Demonstration baseline: preserve source order for open tickets.
export function reviewQueue(tickets) {
  return tickets.filter(ticket => ticket.status === 'open');
}
