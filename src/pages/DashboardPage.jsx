import { useState } from "react";
import { Link } from "react-router";
import { AREAS } from "../services/settings";
import { useDashboard } from "../hooks/useTasks";
import Message from "../components/Message";
import Spinner from "../components/Spinner";

export default function DashboardPage() {
  // The selected area only matters to this page, so it is local UI state.
  const [area, setArea] = useState("All");
  // All numbers come from a memoized selector (selectDashboardStats).
  const { stats, error, isPending: loading, refetch: reload } = useDashboard(area);

  if (loading) return <Spinner text="Loading dashboard…" />;
  if (error) return <Message error title="Could not load the dashboard." text={error.message} buttonText="Try again" onClick={reload} />;

  // Link to the task list with the same filters, e.g. /tasks?status=Planned&area=Design
  const listLink = (field, value) => {
    const params = new URLSearchParams({ [field]: value });
    if (area !== "All") params.set("area", area);
    return "/tasks?" + params;
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">AT A GLANCE</span>
          <h1>Dashboard<span>.</span></h1>
        </div>
        <select aria-label="Filter by area" value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="All">All areas</option>
          {AREAS.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>

      <div className="stats">
        <Stat label="Total tasks" value={stats.total} />
        <Stat label="Completed" value={`${stats.completedPercent}%`} />
        <Stat label="Open tasks" value={stats.open} />
        <Stat label="Overdue" value={stats.overdue} />
        <Stat label="Planned hours" value={stats.hours} />
      </div>

      <div className="grid two">
        <Breakdown title="By status" rows={stats.byStatus} field="status" total={stats.total} listLink={listLink} />
        <Breakdown title="By priority" rows={stats.byPriority} field="priority" total={stats.total} listLink={listLink} />
      </div>

      <section className="card">
        <h2>Next up</h2>
        {stats.upcoming.length === 0 && <p className="muted">Nothing left to do here.</p>}
        <ul className="link-list">
          {stats.upcoming.map((task) => (
            <li key={task.id}>
              <Link to={`/tasks/${task.id}`}>{task.name}</Link>
              <span className="muted">Due {task.dueDate}</span>
            </li>
          ))}
        </ul>
        <Link className="button secondary" to="/tasks">See all tasks</Link>
      </section>
    </>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Breakdown({ title, rows, field, total, listLink }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {rows.map(({ label, count }) => (
        <Link key={label} className="bar-row" to={listLink(field, label)}>
          <span>{label}</span>
          <span className="bar">
            <span style={{ width: total ? (count / total) * 100 + "%" : 0 }} />
          </span>
          <strong>{count}</strong>
        </Link>
      ))}
    </section>
  );
}
