import { playerChangelog } from './playerChangelog';

export function initReleaseNotes() {
  const openButton = document.querySelector<HTMLButtonElement>('#release-notes-button');
  const closeButton = document.querySelector<HTMLButtonElement>('#release-notes-close');
  const dialog = document.querySelector<HTMLDialogElement>('#release-notes-dialog');
  const list = document.querySelector<HTMLElement>('#release-notes-list');

  for (const release of playerChangelog) {
    const section = document.createElement('section');
    section.className = 'release-notes__release';

    const heading = document.createElement('h3');
    heading.textContent = release.title;
    const changes = document.createElement('ul');
    for (const change of release.changes) {
      const item = document.createElement('li');
      item.textContent = change;
      changes.append(item);
    }
    section.append(heading, changes);
    list.append(section);
  }

  openButton.addEventListener('click', () => dialog.showModal());
  closeButton.addEventListener('click', () => dialog.close());

  // The game listens for movement keys on window; let arrow keys scroll here.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
}
