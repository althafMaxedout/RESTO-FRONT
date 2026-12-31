export function Button({ children, className = "secondary", type = "button", ...props }) {
  return <button type={type} className={`button ${className}`} {...props}>{children}</button>;
}

export function Pill({ children, state = "" }) {
  return <span className={`pill ${state}`}>{children}</span>;
}

export function Field({ label, type = "text", ...props }) {
  if (type === "checkbox") {
    return <label className="check wide"><input type={type} {...props} />{label}</label>;
  }
  return <label>{label}<input type={type} {...props} /></label>;
}

export function Panel({ children, className = "" }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function Empty({ title, children }) {
  return <div className="empty"><h2>{title}</h2><p>{children}</p></div>;
}

export function Grid({ headers, rows }) {
  const stacked = headers.length >= 3;
  return (
    <div className="table-scroll" role="region" aria-label={`${headers[0]} table`} tabIndex={0}>
      <table className={stacked ? "stacked-table" : ""} role="table">
        <thead role="rowgroup">
          <tr role="row">
            {headers.map(header => <th key={header} role="columnheader" scope="col">{header}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(({ id, cells }) => (
            <tr key={id} role="row">
              {cells.map((value, index) => (
                <td key={headers[index]} role="cell">
                  {stacked && index > 0 && index < cells.length - 1 && (
                    <span className="cell-label" aria-hidden="true">{headers[index]}</span>
                  )}
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Metric({ label, value, detail }) {
  return <Panel className="metric"><p>{label}</p><strong>{value}</strong>{detail && <small>{detail}</small>}</Panel>;
}

export function Pagination({ data, page, goToPage }) {
  if (!data.previous && !data.next) return null;
  return (
    <div className="pagination">
      <span><small>Page {page}</small></span>
      <Button className="secondary small" disabled={!data.previous} onClick={() => goToPage(page - 1)}>Previous</Button>
      <Button className="secondary small" disabled={!data.next} onClick={() => goToPage(page + 1)}>Next</Button>
    </div>
  );
}

const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
export const calendarDate = iso => dateLabel.format(new Date(`${iso}T00:00:00Z`));
export const fullName = user => [user.first_name, user.last_name].filter(Boolean).join(" ");
