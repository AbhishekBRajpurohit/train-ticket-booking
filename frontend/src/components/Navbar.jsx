import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="nav">
      <Link to="/trains" className="brand">RailSeat</Link>
      <nav>
        <NavLink to="/trains">Trains</NavLink>
        <NavLink to="/track">Track PNR</NavLink>
        {user && <NavLink to="/my-bookings">My bookings</NavLink>}
      </nav>
      <div className="nav-user">
        {user ? (
          <>
            <span>{user.name}</span>
            <button className="btn btn-ghost" onClick={handleLogout}>Log out</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost">Log in</Link>
            <Link to="/register" className="btn btn-primary">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
