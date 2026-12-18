import { Link } from 'react-router-dom';

export default function TrainCard({ train }) {
  const seatCount = train.coaches.length * train.rows * train.cols;
  return (
    <Link to={`/trains/${train._id}`} className="train-card">
      <div className="train-time">{train.departureTime}</div>
      <div className="train-main">
        <h3>{train.name} <span className="muted">#{train.trainNumber}</span></h3>
        <p className="route">{train.from} to {train.to}</p>
      </div>
      <div className="train-meta">
        <span>{train.coaches.length} coach{train.coaches.length > 1 ? 'es' : ''}</span>
        <span>{seatCount} seats</span>
      </div>
    </Link>
  );
}
