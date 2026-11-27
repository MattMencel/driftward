import { Board } from './Board';

export const App = () => (
  <div className="app">
    <header>DRIFTWARD</header>
    <Board cols={24} rows={18} />
  </div>
);
