import { Link, useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { useFavoriteTasks } from "../hooks/useFavorites";
import { StatusBadge } from "../components/TaskCard";
import Message from "../components/Message";
import Spinner from "../components/Spinner";

// Protected page: only reachable when logged in (see ProtectedRoute).
export default function ProfilePage() {
  const { user, logout, error } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    if (await logout()) navigate("/login");
  }

  return (
    <>
      <section className="card login">
        <span className="eyebrow">YOUR ACCOUNT</span>
        <h1>Profile</h1>
        <dl className="facts">
          <dt>Email</dt>
          <dd>{user.email}</dd>
          <dt>UID</dt>
          <dd>{user.uid}</dd>
        </dl>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="button danger" onClick={handleLogout}>Log out</button>
      </section>
      <StarredTasks />
    </>
  );
}

// Personalized: the tasks this user starred (favorites slice + memoized selector).
function StarredTasks() {
  const { tasks, isPending, error, refetch } = useFavoriteTasks();

  return (
    <section className="card login">
      <h2>Your starred tasks</h2>
      {isPending && <Spinner text="Loading starred tasks…" />}
      {error && <Message error title="Could not load your tasks." text={error.message} buttonText="Try again" onClick={refetch} />}
      {!isPending && !error && tasks.length === 0 && (
        <p className="muted">
          No starred tasks yet. Open a task and press <strong>☆ Star</strong> to keep it here.
        </p>
      )}
      {!isPending && !error && tasks.length > 0 && (
        <ul className="link-list">
          {tasks.map((task) => (
            <li key={task.id}>
              <Link to={`/tasks/${task.id}`}>{task.name}</Link>
              <StatusBadge status={task.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
