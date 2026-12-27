export const NotFound = ({ what }: { what: string }) => (
  <div className="empty-state">
    <h1>Can’t find that {what}</h1>
    <p className="muted">
      A ranking in progress is saved in the browser where you started it. Open it there, or share it
      as a link once it’s finished.
    </p>
    <a className="button primary" href="#/">
      Start a new ranking
    </a>
  </div>
);
