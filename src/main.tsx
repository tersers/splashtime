import { render } from 'preact';
import { App } from './ui/App';
import { Tooltip } from './ui/Tooltip';
import './styles.css';

render(
  <>
    <App />
    <Tooltip />
  </>,
  document.getElementById('app')!,
);
