export const departureEvent = "workspace:request-departure";
export function requestDeparture(action: () => void) {
  const event = new CustomEvent(departureEvent, {
    cancelable: true,
    detail: action,
  });
  if (window.dispatchEvent(event)) action();
}
