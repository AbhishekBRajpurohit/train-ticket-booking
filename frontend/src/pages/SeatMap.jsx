import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import client, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SeatGrid from '../components/SeatGrid';

export default function SeatMap() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [train, setTrain] = useState(null);
  const [seatMap, setSeatMap] = useState({});
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [booking, setBooking] = useState(false);

  const loadSeats = useCallback(async () => {
    const res = await client.get(`/trains/${id}/seats`);
    setSeatMap(res.data);
  }, [id]);

  useEffect(() => {
    setLoading(true);
    Promise.all([client.get(`/trains/${id}`), loadSeats()])
      .then(([t]) => setTrain(t.data))
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [id, loadSeats]);

  const book = async () => {
    if (!user) return navigate('/login', { state: { from: location.pathname } });
    setBooking(true);
    setError('');
    setNotice('');
    try {
      const res = await client.post('/bookings', { trainId: id, seatId: selected.id });
      navigate(`/booking/${res.data.pnr}`, { replace: true });
    } catch (err) {
      if (err.response?.status === 409) {
        // Someone else got there first: refresh the map and ask the user to pick again.
        setNotice(`Seat ${selected.seatNumber} was just booked by someone else. Seats are refreshed. Pick another.`);
        setSelected(null);
        await loadSeats().catch(() => {});
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setBooking(false);
    }
  };

  if (loading) return <p className="status">Loading seats…</p>;
  if (!train) return <main className="page"><p className="error">{error || 'Train not found'}</p></main>;

  return (
    <main className="page">
      <h1>{train.name} <span className="muted">#{train.trainNumber}</span></h1>
      <p className="route">{train.from} to {train.to}, departs {train.departureTime}</p>

      <ul className="legend">
        <li><span className="swatch" /> Available</li>
        <li><span className="swatch swatch-selected" /> Your pick</li>
        <li><span className="swatch swatch-booked" /> Booked</li>
      </ul>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="coaches">
        {Object.keys(seatMap).sort().map((coach) => (
          <SeatGrid
            key={coach}
            coach={coach}
            seats={seatMap[coach]}
            cols={train.cols}
            selectedId={selected?.id}
            disabled={booking}
            onSelect={(seat) => { setSelected(seat); setNotice(''); }}
          />
        ))}
      </div>

      <div className="book-bar">
        <span>{selected ? `Seat ${selected.seatNumber} selected` : 'Select an available seat to continue'}</span>
        <button className="btn btn-primary" disabled={!selected || booking} onClick={book}>
          {booking ? 'Booking…' : user ? 'Book seat' : 'Log in to book'}
        </button>
      </div>
    </main>
  );
}
