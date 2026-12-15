
function formatInline(text, keyPrefix) {
  const pattern = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
  const parts = text.split(pattern);

  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;

    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={key}>{part.slice(1, -1)}</code>;
    }

    return part;
  });
}

function FormattedContent({ content = "" }) {
  const lines = content.split("\n");
  const elements = [];
  let listItems = [];
  let listType = null;

  function closeList() {
    if (listItems.length > 0) {
      const ListTag = listType === "ordered" ? "ol" : "ul";

      elements.push(
        <ListTag key={`list-${elements.length}`}>
          {listItems}
        </ListTag>
      );

      listItems = [];
      listType = null;
    }
  }

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (!trimmed) {
      closeList();
      return;
    }

    const unordered = trimmed.match(/^[-*]\s+(.+)$/);
    const ordered = trimmed.match(/^\d+\.\s+(.+)$/);

    if (unordered || ordered) {
      const type = unordered ? "unordered" : "ordered";

      if (listType && listType !== type) {
        closeList();
      }

      listType = type;

      listItems.push(
        <li key={`item-${index}`}>
          {formatInline(
            (unordered || ordered)[1],
            `item-${index}`
          )}
        </li>
      );

      return;
    }

    closeList();

    if (trimmed.startsWith("> ")) {
      elements.push(
        <blockquote key={`quote-${index}`}>
          {formatInline(trimmed.slice(2), `quote-${index}`)}
        </blockquote>
      );

      return;
    }

    if (trimmed.startsWith("### ")) {
      elements.push(
        <h3 key={`heading-${index}`}>
          {formatInline(trimmed.slice(4), `heading-${index}`)}
        </h3>
      );

      return;
    }

    if (trimmed.startsWith("## ")) {
      elements.push(
        <h2 key={`heading-${index}`}>
          {formatInline(trimmed.slice(3), `heading-${index}`)}
        </h2>
      );

      return;
    }

    elements.push(
      <p key={`paragraph-${index}`}>
        {formatInline(trimmed, `paragraph-${index}`)}
      </p>
    );
  });

  closeList();

  return <div className="formatted-content">{elements}</div>;
}

export default FormattedContent;
