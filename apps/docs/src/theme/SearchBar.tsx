import BrowserOnly from '@docusaurus/BrowserOnly';
import { useColorMode } from '@docusaurus/theme-common';
import { createElement } from 'react';

function SearchBox() {
  const { colorMode } = useColorMode();
  return createElement('pagefind-searchbox', { 'data-pf-theme': colorMode });
}

// Docusaurus shows this component in the navbar. Pagefind writes the code of
// the element after the build, so `pnpm docs:dev` has no search box.
export default function SearchBar() {
  return <BrowserOnly>{() => <SearchBox />}</BrowserOnly>;
}
