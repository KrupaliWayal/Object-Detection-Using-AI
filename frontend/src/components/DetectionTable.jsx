// Shared table used by both the Detect page and the History detail view.
export default function DetectionTable({ detections, emptyMessage }) {
  if (!detections || detections.length === 0) {
    return <p className="empty">{emptyMessage}</p>;
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Label</th>
          <th>Confidence</th>
          <th>Box (left, top, right, bottom)</th>
        </tr>
      </thead>
      <tbody>
        {detections.map((item, index) => (
          <tr key={item.id ?? `${item.label}-${index}`}>
            <td>{item.label}</td>
            <td>{Math.round(item.confidence * 100)}%</td>
            <td>{item.box.join(", ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
