// Placeholder for a real Angular remote. Target build (when the app lands):
// @angular-architects/native-federation builder, zoneless, with
// skip: ['@angular/*', 'rxjs'] so output contains only relative imports —
// exactly the contract this host already loads. Exposes mount(el) wrapping
// an Angular Elements custom element or a bootstrapModule into el.

export function mount(el) {
  el.innerHTML = `
    <div>
      <h3>ng-placeholder</h3>
      <p>Plain ESM module standing in for the Angular remote.
      Same remoteEntry.json contract; swap the build, not the host.</p>
      <p data-singleton-check="n/a">no shared deps (zoneless, skip list)</p>
    </div>`;
  return Promise.resolve();
}
