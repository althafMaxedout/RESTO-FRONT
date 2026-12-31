export function Icon({ name }) {
  return <svg className="icon" aria-hidden="true"><use href={'#' + name} /></svg>
}

export function Seat({ location }) {
  return <span className="seat">Table {location.table} <span>·</span> Seat {location.seat}</span>
}
