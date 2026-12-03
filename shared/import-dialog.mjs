// shared/import-dialog.mjs - fenêtre « Comment importer ce fichier ? » : Fusionner / Tout remplacer / Annuler.
// Remplace window.confirm, dont « Annuler » voulait dire « Remplacer ».
// Résout 'merge', 'replace' ou null (annulé : on n'importe rien).

// Choix d'après le bouton cliqué ou la touche (Échap = annuler). Pur, testable.
export function choiceOf(returnValue) {
  return returnValue === 'merge' || returnValue === 'replace' ? returnValue : null;
}

export function askImportMode(t, doc = document) {
  return new Promise((resolve) => {
    const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const dlg = el('dialog', 'import-dialog');
    dlg.setAttribute('aria-labelledby', 'import-dialog-title');
    const form = el('form');
    form.method = 'dialog';
    const title = el('h2', null, t('import.title'));
    title.id = 'import-dialog-title';
    const option = (value, label, help, cls) => {
      const b = el('button', `import-choice ${cls}`);
      b.value = value;
      b.append(el('strong', null, label), el('span', null, help));
      return b;
    };
    const merge = option('merge', t('import.merge'), t('import.mergeHelp'), 'is-primary');
    const replace = option('replace', t('import.replaceAll'), t('import.replaceHelp'), 'is-danger');
    const cancel = el('button', 'import-cancel', t('import.cancel'));
    cancel.value = 'cancel';
    form.append(title, merge, replace, cancel);
    dlg.append(form);
    dlg.addEventListener('close', () => { const v = choiceOf(dlg.returnValue); dlg.remove(); resolve(v); }, { once: true });
    doc.body.append(dlg);
    dlg.showModal();
    merge.focus();
  });
}
