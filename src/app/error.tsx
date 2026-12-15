"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const db = /database|P1001|P2024|connection pool|Can't reach/i.test(
    error.message || ""
  );

  return (
    <div className="card stack" style={{ margin: "2rem auto", maxWidth: 480 }}>
      <div className="hero-mark">Lending Subscription</div>
      <h1>{db ? "Database is busy" : "Something went wrong"}</h1>
      <p className="muted" style={{ margin: 0 }}>
        {db
          ? "The database did not answer in time. Wait a second and try again."
          : "This page failed to load."}
      </p>
      <div>
        <button className="btn btn-primary" type="button" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </div>
  );
}
