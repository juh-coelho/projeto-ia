import { useEffect, useRef, useState } from "react";
import "./RichTextEditor.css";

function escapeHtml(text = "") {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function encodeSpoilerToken(label, content) {
  const safeLabel =
    String(label || "Spoiler")
      .replace(/::/g, ":")
      .replace(/!</g, "")
      .replace(/\r?\n/g, " ")
      .trim() || "Spoiler";

  const safeContent = String(content || "")
    .replace(/!</g, "")
    .replace(/\r?\n/g, " ")
    .trim();

  return `>!${safeLabel}::${safeContent}!<`;
}

function createSpoilerChipHtml(label, content) {
  const safeLabel = escapeHtml(label || "Spoiler");
  const safeContent = escapeHtml(content || "");

  return `<span class="editor-spoiler-chip" contenteditable="false" data-spoiler-label="${safeLabel}" data-spoiler-text="${safeContent}" title="Spoiler: ${safeLabel}"><span class="editor-spoiler-badge">Spoiler: ${safeLabel}</span><span class="editor-spoiler-text">${safeContent}</span><button type="button" class="editor-spoiler-remove" title="Remover proteção de spoiler" aria-label="Remover proteção de spoiler">×</button></span>`;
}

function inlineMarkdownToHtml(text = "") {
  const tokenPattern =
    /(>![\s\S]*?!<|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

  const parts = [];
  let lastIndex = 0;

  for (const match of text.matchAll(tokenPattern)) {
    const part = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      parts.push(escapeHtml(text.slice(lastIndex, start)));
    }

    if (part.startsWith(">!") && part.endsWith("!<")) {
      const inner = part.slice(2, -2);
      const separatorIndex = inner.indexOf("::");
      const label =
        separatorIndex !== -1
          ? inner.slice(0, separatorIndex).trim()
          : "Spoiler";
      const content =
        separatorIndex !== -1
          ? inner.slice(separatorIndex + 2).trim()
          : inner.trim();

      parts.push(createSpoilerChipHtml(label, content));
    } else if (part.startsWith("***") && part.endsWith("***") && part.length > 6) {
      parts.push(`<strong><em>${escapeHtml(part.slice(3, -3))}</em></strong>`);
    } else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      parts.push(`<strong>${escapeHtml(part.slice(2, -2))}</strong>`);
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      parts.push(`<em>${escapeHtml(part.slice(1, -1))}</em>`);
    } else if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      parts.push(`<code>${escapeHtml(part.slice(1, -1))}</code>`);
    } else {
      parts.push(escapeHtml(part));
    }

    lastIndex = start + part.length;
  }

  if (lastIndex < text.length) {
    parts.push(escapeHtml(text.slice(lastIndex)));
  }

  return parts.join("");
}

function markdownToEditorHtml(markdown = "") {
  if (!markdown.trim()) {
    return "<p><br></p>";
  }

  const lines = markdown.split("\n");
  const blocks = [];
  let listItems = [];
  let listType = null;

  function flushList() {
    if (listItems.length > 0) {
      const tag = listType === "ordered" ? "ol" : "ul";
      blocks.push(`<${tag}>${listItems.join("")}</${tag}>`);
      listItems = [];
      listType = null;
    }
  }

  lines.forEach((rawLine) => {
    const line = rawLine.trim();

    if (!line) {
      flushList();
      return;
    }

    const unorderedMatch = line.match(/^[-*]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);

    if (unorderedMatch || orderedMatch) {
      const currentType = unorderedMatch ? "unordered" : "ordered";

      if (listType && listType !== currentType) {
        flushList();
      }

      listType = currentType;
      const itemContent = (unorderedMatch || orderedMatch)[1];
      listItems.push(`<li>${inlineMarkdownToHtml(itemContent)}</li>`);
      return;
    }

    flushList();

    if (line.startsWith("> ") && !line.startsWith(">!")) {
      blocks.push(
        `<blockquote>${inlineMarkdownToHtml(line.slice(2))}</blockquote>`
      );
      return;
    }

    if (line.startsWith("### ")) {
      blocks.push(`<h3>${inlineMarkdownToHtml(line.slice(4))}</h3>`);
      return;
    }

    if (line.startsWith("## ")) {
      blocks.push(`<h2>${inlineMarkdownToHtml(line.slice(3))}</h2>`);
      return;
    }

    if (line.startsWith("# ")) {
      blocks.push(`<h1>${inlineMarkdownToHtml(line.slice(2))}</h1>`);
      return;
    }

    blocks.push(`<p>${inlineMarkdownToHtml(line)}</p>`);
  });

  flushList();

  return blocks.join("") || "<p><br></p>";
}

function serializeInlineNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || "").replace(/\u00A0/g, " ");
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }

  const tag = node.tagName.toLowerCase();

  if (tag === "br") {
    return " ";
  }

  if (node.classList?.contains("editor-spoiler-chip")) {
    const label =
      node.getAttribute("data-spoiler-label") ||
      node
        .querySelector(".editor-spoiler-badge")
        ?.textContent?.replace(/^Spoiler:\s*/i, "") ||
      "Spoiler";

    const spoilerText =
      node.getAttribute("data-spoiler-text") ||
      node.querySelector(".editor-spoiler-text")?.textContent ||
      "";

    if (!spoilerText.trim()) return "";

    return encodeSpoilerToken(label, spoilerText);
  }

  if (
    node.classList?.contains("editor-spoiler-badge") ||
    node.classList?.contains("editor-spoiler-remove")
  ) {
    return "";
  }

  const childrenText = Array.from(node.childNodes)
    .map(serializeInlineNode)
    .join("");

  if (!childrenText.trim()) return "";

  if (tag === "strong" || tag === "b") {
    return `**${childrenText.trim()}**`;
  }

  if (tag === "em" || tag === "i") {
    return `*${childrenText.trim()}*`;
  }

  if (tag === "code") {
    return `\`${childrenText.trim().replace(/`/g, "'")}\``;
  }

  return childrenText;
}

function editorHtmlToMarkdown(container) {
  if (!container) return "";

  const lines = [];

  Array.from(container.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").replace(/\u00A0/g, " ").trim();
      if (text) lines.push(text);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    const tag = node.tagName.toLowerCase();

    if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.querySelectorAll(":scope > li"));

      items.forEach((li, index) => {
        const itemText = Array.from(li.childNodes)
          .map(serializeInlineNode)
          .join("")
          .replace(/\s{2,}/g, " ")
          .trim();

        if (itemText) {
          const prefix = tag === "ol" ? `${index + 1}. ` : "- ";
          lines.push(`${prefix}${itemText}`);
        }
      });

      lines.push("");
      return;
    }

    const inlineText = Array.from(node.childNodes)
      .map(serializeInlineNode)
      .join("")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!inlineText) {
      return;
    }

    if (tag === "h1") {
      lines.push(`# ${inlineText}`, "");
    } else if (tag === "h2") {
      lines.push(`## ${inlineText}`, "");
    } else if (tag === "h3") {
      lines.push(`### ${inlineText}`, "");
    } else if (tag === "blockquote") {
      lines.push(`> ${inlineText}`, "");
    } else {
      lines.push(inlineText, "");
    }
  });

  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function RichTextEditor({
  id,
  value = "",
  onChange,
  placeholder = "Escreva o conteúdo da sua publicação...",
  minHeight = 220
}) {
  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const lastSerializedRef = useRef(value);

  const [isEmpty, setIsEmpty] = useState(!value.trim());
  const [showSpoilerForm, setShowSpoilerForm] = useState(false);
  const [spoilerTopic, setSpoilerTopic] = useState("");
  const [selectedSpoilerText, setSelectedSpoilerText] = useState("");
  const [spoilerError, setSpoilerError] = useState("");

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (value !== lastSerializedRef.current) {
      editor.innerHTML = markdownToEditorHtml(value);
      lastSerializedRef.current = value;
      setIsEmpty(!value.trim());
    }
  }, [value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.innerHTML = markdownToEditorHtml(value);
    setIsEmpty(!value.trim());
  }, []);

  function syncContent() {
    const editor = editorRef.current;
    if (!editor) return;

    const markdown = editorHtmlToMarkdown(editor);
    lastSerializedRef.current = markdown;
    setIsEmpty(!markdown.trim());
    onChange?.(markdown);
  }

  function applyCommand(command, commandValue = null) {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    document.execCommand(command, false, commandValue);
    syncContent();
  }

  function toggleBlock(tagName) {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    const currentBlock = document.queryCommandValue("formatBlock");

    if (
      currentBlock &&
      currentBlock.toLowerCase() === tagName.toLowerCase()
    ) {
      document.execCommand("formatBlock", false, "P");
    } else {
      document.execCommand("formatBlock", false, tagName);
    }

    syncContent();
  }

  function toggleInlineCode() {
    const editor = editorRef.current;
    const selection = window.getSelection();

    if (!editor || !selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    const parentCode =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer.closest("code")
        : range.commonAncestorContainer.parentElement?.closest("code");

    if (parentCode && editor.contains(parentCode)) {
      const textNode = document.createTextNode(parentCode.textContent || "");
      parentCode.replaceWith(textNode);
      syncContent();
      return;
    }

    const selectedText = range.toString();
    if (!selectedText.trim()) return;

    const codeEl = document.createElement("code");
    codeEl.textContent = selectedText;
    range.deleteContents();
    range.insertNode(codeEl);

    selection.removeAllRanges();
    syncContent();
  }

  function handleOpenSpoilerForm() {
    const editor = editorRef.current;
    const selection = window.getSelection();

    if (!editor || !selection || selection.rangeCount === 0) {
      setSpoilerError("Selecione o trecho com spoiler antes de ocultar.");
      return;
    }

    const range = selection.getRangeAt(0);

    if (!editor.contains(range.commonAncestorContainer)) {
      setSpoilerError("Selecione um trecho dentro do texto da publicação.");
      return;
    }

    const text = range.toString().replace(/\u00A0/g, " ").trim();

    if (!text) {
      setSpoilerError("Selecione a palavra ou frase que contém spoiler.");
      return;
    }

    savedRangeRef.current = range.cloneRange();
    setSelectedSpoilerText(text);
    setSpoilerTopic("");
    setSpoilerError("");
    setShowSpoilerForm(true);
  }

  function handleConfirmSpoiler(event) {
    event.preventDefault();

    const editor = editorRef.current;
    const range = savedRangeRef.current;
    const label = spoilerTopic.trim() || "Spoiler";

    if (!editor || !range) {
      setShowSpoilerForm(false);
      return;
    }

    const rawText = range.toString().replace(/\u00A0/g, " ").trim();
    if (!rawText) {
      setShowSpoilerForm(false);
      return;
    }

    const chip = document.createElement("span");
    chip.className = "editor-spoiler-chip";
    chip.contentEditable = "false";
    chip.setAttribute("data-spoiler-label", label);
    chip.setAttribute("data-spoiler-text", rawText);
    chip.title = `Spoiler: ${label}`;

    const badge = document.createElement("span");
    badge.className = "editor-spoiler-badge";
    badge.textContent = `Spoiler: ${label}`;

    const textSpan = document.createElement("span");
    textSpan.className = "editor-spoiler-text";
    textSpan.textContent = rawText;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "editor-spoiler-remove";
    removeBtn.title = "Remover proteção de spoiler";
    removeBtn.setAttribute("aria-label", "Remover proteção de spoiler");
    removeBtn.textContent = "×";

    chip.appendChild(badge);
    chip.appendChild(textSpan);
    chip.appendChild(removeBtn);

    range.deleteContents();
    range.insertNode(chip);

    const spacer = document.createTextNode(" ");
    chip.after(spacer);

    const selection = window.getSelection();
    if (selection) {
      const afterRange = document.createRange();
      afterRange.setStartAfter(spacer);
      afterRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(afterRange);
    }

    savedRangeRef.current = null;
    setShowSpoilerForm(false);
    setSpoilerTopic("");
    setSelectedSpoilerText("");
    setSpoilerError("");
    syncContent();
  }

  function handleEditorClick(event) {
    const removeButton = event.target.closest(".editor-spoiler-remove");

    if (removeButton) {
      event.preventDefault();
      const chip = removeButton.closest(".editor-spoiler-chip");

      if (chip) {
        const savedText =
          chip.getAttribute("data-spoiler-text") ||
          chip.querySelector(".editor-spoiler-text")?.textContent ||
          "";
        const plainText = document.createTextNode(savedText);
        chip.replaceWith(plainText);
        syncContent();
      }
    }
  }

  function handlePaste(event) {
    event.preventDefault();
    const plainText = event.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, plainText);
    syncContent();
  }

  return (
    <div className="rich-editor">
      <div
        className="rich-editor-toolbar"
        role="toolbar"
        aria-label="Formatação de texto"
      >
        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            applyCommand("bold");
          }}
          title="Negrito"
        >
          <strong>B</strong>
        </button>

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            applyCommand("italic");
          }}
          title="Itálico"
        >
          <em>I</em>
        </button>

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            toggleInlineCode();
          }}
          title="Código"
        >
          {"</>"}
        </button>

        <span className="rich-toolbar-divider" />

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            toggleBlock("H1");
          }}
          title="Título"
        >
          Título
        </button>

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            toggleBlock("H2");
          }}
          title="Subtítulo"
        >
          Subtítulo
        </button>

        <span className="rich-toolbar-divider" />

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            applyCommand("insertUnorderedList");
          }}
          title="Lista com marcadores"
        >
          • Lista
        </button>

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            applyCommand("insertOrderedList");
          }}
          title="Lista numerada"
        >
          1. Lista
        </button>

        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            toggleBlock("BLOCKQUOTE");
          }}
          title="Citação"
        >
          ❝ Citação
        </button>

        <span className="rich-toolbar-divider" />

        <button
          type="button"
          className="rich-spoiler-button"
          onMouseDown={(event) => {
            event.preventDefault();
            handleOpenSpoilerForm();
          }}
          title="Ocultar trecho com spoiler"
        >
          Ocultar spoiler
        </button>
      </div>

      {spoilerError && (
        <div className="rich-editor-notice">
          <span>{spoilerError}</span>
          <button
            type="button"
            onClick={() => setSpoilerError("")}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      {showSpoilerForm && (
        <div className="rich-spoiler-popover">
          <div className="rich-spoiler-popover-header">
            <strong>Adicionar proteção contra spoiler</strong>
            <small>
              Trecho selecionado:{" "}
              <em>
                "
                {selectedSpoilerText.length > 60
                  ? `${selectedSpoilerText.slice(0, 60)}...`
                  : selectedSpoilerText}
                "
              </em>
            </small>
          </div>

          <div className="rich-spoiler-popover-fields">
            <label htmlFor={`${id || "editor"}-spoiler-topic`}>
              Do que é este spoiler?
            </label>

            <input
              id={`${id || "editor"}-spoiler-topic`}
              type="text"
              value={spoilerTopic}
              onChange={(event) => setSpoilerTopic(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleConfirmSpoiler(event);
                }
              }}
              placeholder="Ex.: Capítulo 4, final do jogo, temporada 2..."
              autoFocus
            />

            <div className="rich-spoiler-popover-actions">
              <button
                type="button"
                className="rich-spoiler-cancel"
                onClick={() => {
                  setShowSpoilerForm(false);
                  setSpoilerTopic("");
                }}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="rich-spoiler-confirm"
                onClick={handleConfirmSpoiler}
              >
                Ocultar trecho
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rich-editor-body">
        {isEmpty && (
          <span className="rich-editor-placeholder" aria-hidden="true">
            {placeholder}
          </span>
        )}

        <div
          id={id}
          ref={editorRef}
          className="rich-editor-content"
          contentEditable
          role="textbox"
          aria-multiline="true"
          style={{ minHeight: `${minHeight}px` }}
          onInput={syncContent}
          onClick={handleEditorClick}
          onPaste={handlePaste}
        />
      </div>
    </div>
  );
}

export default RichTextEditor;