// Ticket-style card used on the success, track and my-bookings pages.
export default function TicketCard({ booking, children }) {
  const { pnr, train, seat, status, bookedAt, cancelledAt } = booking;
  const fmt = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <article className={`ticket ${status === 'cancelled' ? 'ticket-cancelled' : ''}`}>
      <div className="ticket-main">
        <p className="ticket-route">{train?.from} to {train?.to}</p>
        <p>{train?.name} <span className="muted">#{train?.trainNumber}</span>, departs {train?.departureTime}</p>
        <p>Seat <strong>{seat?.seatNumber}</strong></p>
        <p className="muted">
          Booked {fmt(bookedAt)}
          {cancelledAt && <>, cancelled {fmt(cancelledAt)}</>}
        </p>
        {children}
      </div>
      <div className="ticket-stub">
        <span className="stub-label">PNR</span>
        <span className="pnr">{pnr}</span>
        <span className={`badge badge-${status}`}>{status}</span>
      </div>
    </article>
  );
}
