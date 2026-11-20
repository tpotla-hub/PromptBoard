// Runs in Figma's sandbox: has access to the canvas (figma.*) but not the DOM.
// __html__ is injected by Figma with the contents of the manifest's "ui" file.
figma.showUI(__html__, { width: 320, height: 200, title: "PromptBoard" });
