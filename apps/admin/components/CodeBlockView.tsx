"use client";

import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

export function CodeBlockView({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper className="code-edit">
      <input
        className="code-edit-lang"
        value={(node.attrs.language as string | null) ?? ""}
        onChange={(e) => updateAttributes({ language: e.target.value || null })}
        placeholder='language  title="file.ts"  {2}'
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      <pre>
        <NodeViewContent<"code"> as="code" />
      </pre>
    </NodeViewWrapper>
  );
}
