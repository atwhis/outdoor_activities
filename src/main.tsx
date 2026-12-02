import { createRoot } from 'react-dom/client';
import { Component,type ReactNode } from 'react';
import App from './App';
import './style.css';

class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<main className="fatal-error"><h1>暂时无法显示页面 · Unable to display this page</h1><button onClick={()=>location.reload()}>重新加载 · Reload</button></main>:this.props.children;}
}
createRoot(document.getElementById('root')!).render(<ErrorBoundary><App/></ErrorBoundary>);
