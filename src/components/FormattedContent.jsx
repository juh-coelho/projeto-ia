import { useState } from "react";

function InlineSpoiler({ label, content }) {
  const [revealed, setRevealed] = useState(false);
  const safeLabel = (label || "Spoiler").trim() || "Spoiler";

  return (
    <span
      role="button"
      tabIndex={0}
      className={
        revealed
          ? "inline-spoiler is-revealed"
          : "inline-spoiler is-hidden"
      }
      title={
        revealed
          ? `Spoiler (${safeLabel}) — clique para ocultar novamente`
          : `Spoiler: ${safeLabel} — clique para revelar`
      }
      aria-label={
        revealed
          ? `Spoiler revelado (${safeLabel}). Clique para ocultar.`
          : `Spoiler oculto sobre ${safeLabel}. Clique para revelar.`
      }
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setRevealed((previous) => !previous);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          setRevealed((previous) => !previous);
        }
      }}
    >
      {revealed ? (
        <span className="inline-spoiler-content">
          {content}{" "}
          <small className="inline-spoiler-rehide">(ocultar)</small>
        </span>
      ) : (
        <span className="inline-spoiler-mask">
          Spoiler: {safeLabel} · clique para revelar
        </span>
      )}
    </span>
  );
}

function parseSpoilerToken(token) {
  const inner = token.slice(2, -2);
  const separatorIndex = inner.indexOf("::");

  if (separatorIndex === -1) {
    return {
      label: "Spoiler",
      content: inner.trim()
    };
  }

  const label =
    inner.slice(0, separatorIndex).replace(/\s+/g, " ").trim() || "Spoiler";
  const content = inner.slice(separatorIndex + 2).trim();

  return { label, content };
}

function formatInline(text, keyPrefix, preview = false) {
  const tokenPattern =
    /(>![\s\S]*?!<|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

  const nodes = [];
  let lastIndex = 0;
  let matchIndex = 0;

  for (const match of text.matchAll(tokenPattern)) {
    const matchedText = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }

    const key = `${keyPrefix}-${matchIndex++}`;

    if (matchedText.startsWith(">!") && matchedText.endsWith("!<")) {
      const { label, content } = parseSpoilerToken(matchedText);

      if (preview) {
        nodes.push(
          <span key={key} className="preview-inline-spoiler">
            {content}
          </span>
        );
      } else {
        nodes.push(
          <InlineSpoiler
            key={key}
            label={label}
            content={content}
          />
        );
      }
    } else if (
      matchedText.startsWith("***") &&
      matchedText.endsWith("***") &&
      matchedText.length > 6
    ) {
      nodes.push(
        <strong key={key}>
          <em>{matchedText.slice(3, -3)}</em>
        </strong>
      );
    } else if (
      matchedText.startsWith("**") &&
      matchedText.endsWith("**") &&
      matchedText.length > 4
    ) {
      nodes.push(
        <strong key={key}>{matchedText.slice(2, -2)}</strong>
      );
    } else if (
      matchedText.startsWith("*") &&
      matchedText.endsWith("*") &&
      matchedText.length > 2
    ) {
      nodes.push(
        <em key={key}>{matchedText.slice(1, -1)}</em>
      );
    } else if (
      matchedText.startsWith("`") &&
      matchedText.endsWith("`") &&
      matchedText.length > 2
    ) {
      nodes.push(
        <code key={key}>{matchedText.slice(1, -1)}</code>
      );
    } else {
      nodes.push(matchedText);
    }

    lastIndex = start + matchedText.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function FormattedContent({
  content = "",
  preview = false,
  blurred = false
}) {
  const rawString = String(content || "");
  const lines = rawString.split("\n");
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
            `item-${index}`,
            preview
          )}
        </li>
      );

      return;
    }

    closeList();

    if (trimmed.startsWith("> ") && !trimmed.startsWith(">!")) {
      elements.push(
        <blockquote key={`quote-${index}`}>
          {formatInline(trimmed.slice(2), `quote-${index}`, preview)}
        </blockquote>
      );

      return;
    }

    if (trimmed.startsWith("### ")) {
      elements.push(
        <h3 key={`heading-${index}`}>
          {formatInline(trimmed.slice(4), `heading-${index}`, preview)}
        </h3>
      );

      return;
    }

    if (trimmed.startsWith("## ")) {
      elements.push(
        <h2 key={`heading-${index}`}>
          {formatInline(trimmed.slice(3), `heading-${index}`, preview)}
        </h2>
      );

      return;
    }

    if (trimmed.startsWith("# ")) {
      elements.push(
        <h2 key={`heading-${index}`} className="formatted-main-heading">
          {formatInline(trimmed.slice(2), `heading-${index}`, preview)}
        </h2>
      );

      return;
    }

    elements.push(
      <p key={`paragraph-${index}`}>
        {formatInline(trimmed, `paragraph-${index}`, preview)}
      </p>
    );
  });

  closeList();

  const classes = ["formatted-content"];
  if (preview) classes.push("formatted-content-preview");
  if (blurred) classes.push("formatted-content-blurred");

  return (
    <div className={classes.join(" ")}>
      {elements}
    </div>
  );
}

export default FormattedContent;