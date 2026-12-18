import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client';
import TicketCard from '../components/TicketCard';

export default function TrackPNR() {
  const [params] = useSearchParams();
  const [pnr, setPnr] = useState(params.get('pnr') || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const lookup = async (value) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await client.get(`/bookings/pnr/${encodeURIComponent(value.trim())}`);
      setResult(res.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { if (params.get('pnr')) lookup(params.get('pnr')); /* eslint-disable-next-line */ }, []);

  const submit = (e) => { e.preventDefault(); if (pnr.trim()) lookup(pnr); };

  return (
    <main className="page narrow">
      <h1>Track a booking</h1>
      <form className="filters" onSubmit={submit}>
        <label>PNR<input value={pnr} onChange={(e) => setPnr(e.target.value)} placeholder="TR-2026-123456" required /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Searching…' : 'Track'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {result && <TicketCard booking={result} />}
    </main>
  );
}
