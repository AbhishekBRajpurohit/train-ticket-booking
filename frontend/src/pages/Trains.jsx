import { useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client';
import TrainCard from '../components/TrainCard';

export default function Trains() {
  const [filters, setFilters] = useState({ from: '', to: '' });
  const [applied, setApplied] = useState({ from: '', to: '' });
  const [trains, setTrains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = {};
    if (applied.from.trim()) params.from = applied.from.trim();
    if (applied.to.trim()) params.to = applied.to.trim();
    client.get('/trains', { params })
      .then((res) => !cancelled && setTrains(res.data))
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [applied]);

  const search = (e) => { e.preventDefault(); setApplied(filters); };
  const clear = () => { setFilters({ from: '', to: '' }); setApplied({ from: '', to: '' }); };

  return (
    <main className="page">
      <h1>Find a train</h1>
      <form className="filters" onSubmit={search}>
        <label>From<input value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} placeholder="Mumbai" /></label>
        <label>To<input value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} placeholder="Delhi" /></label>
        <button className="btn btn-primary">Search</button>
        <button type="button" className="btn btn-ghost" onClick={clear}>Clear</button>
      </form>

      {loading && <p className="status">Loading trains…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!loading && !error && trains.length === 0 && (
        <p className="status">No trains match that route. Clear the filters to see all trains.</p>
      )}
      <div className="train-list">
        {trains.map((t) => <TrainCard key={t._id} train={t} />)}
      </div>
    </main>
  );
}
