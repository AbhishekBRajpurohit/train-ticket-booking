import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client';
import TicketCard from '../components/TicketCard';

export default function BookingSuccess() {
  const { pnr } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    client.get(`/bookings/pnr/${pnr}`).then((r) => setData(r.data)).catch((e) => setError(errorMessage(e)));
  }, [pnr]);

  return (
    <main className="page narrow">
      <h1>Seat booked</h1>
      <p className="muted">Save your PNR. Anyone with it can look up this booking.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="status">Loading ticket…</p>}
      {data && <TicketCard booking={data} />}
      <div className="actions">
        <Link className="btn btn-primary" to="/my-bookings">My bookings</Link>
        <Link className="btn btn-ghost" to={`/track?pnr=${pnr}`}>Track this booking</Link>
      </div>
    </main>
  );
}
