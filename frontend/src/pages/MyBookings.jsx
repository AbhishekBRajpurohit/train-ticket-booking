import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client, { errorMessage } from '../api/client';
import TicketCard from '../components/TicketCard';

export default function MyBookings() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (p) => {
    try {
      const res = await client.get('/bookings/my', { params: { page: p, limit: 5 } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => { load(page); }, [page, load]);

  const cancel = async (b) => {
    if (!window.confirm(`Cancel the booking for seat ${b.seatId?.seatNumber}? This releases the seat.`)) return;
    setBusyId(b._id);
    try {
      await client.patch(`/bookings/${b._id}/cancel`);
      await load(page);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="page">
      <h1>My bookings</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="status">Loading your bookings…</p>}
      {data && data.items.length === 0 && (
        <p className="status">No bookings yet. <Link to="/trains">Find a train</Link> to book your first seat.</p>
      )}
      <div className="ticket-list">
        {data?.items.map((b) => (
          <TicketCard
            key={b._id}
            booking={{ pnr: b.pnr, train: b.trainId, seat: b.seatId, status: b.status, bookedAt: b.bookedAt, cancelledAt: b.cancelledAt }}
          >
            {b.status === 'confirmed' && (
              <button className="btn btn-danger" disabled={busyId === b._id} onClick={() => cancel(b)}>
                {busyId === b._id ? 'Cancelling…' : 'Cancel booking'}
              </button>
            )}
          </TicketCard>
        ))}
      </div>
      {data && data.pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="btn btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </main>
  );
}
