// Renders one coach. An aisle gap is drawn after the first half of each row.
export default function SeatGrid({ coach, seats, cols, selectedId, onSelect, disabled }) {
  const half = Math.ceil(cols / 2);
  return (
    <section className="coach" aria-label={`Coach ${coach}`}>
      <h3 className="coach-name">Coach {coach}</h3>
      <div className="coach-body" style={{ '--half': half, '--rest': cols - half, '--after': half + 2 }}>
        {seats.map((seat, i) => {
          const booked = seat.status !== 'available';
          const selected = selectedId === seat.id;
          const afterAisle = i % cols === half;
          return (
            <button
              key={seat.id}
              type="button"
              className={`seat ${booked ? 'seat-booked' : ''} ${selected ? 'seat-selected' : ''} ${afterAisle ? 'seat-aisle' : ''}`}
              disabled={booked || disabled}
              aria-pressed={selected}
              aria-label={`Seat ${seat.seatNumber}, ${booked ? 'booked' : 'available'}`}
              onClick={() => onSelect(seat)}
            >
              {seat.seatNumber.split('-')[1]}
            </button>
          );
        })}
      </div>
    </section>
  );
}
