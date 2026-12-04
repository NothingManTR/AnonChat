import { render } from 'preact';
import './styles/theme.css';
import { App } from './ui/App';

const root = document.getElementById('app');
if (root) {
  render(<App />, root);
}
