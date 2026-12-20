// Заголовок і кнопки сторінки, які сторінка передає в спільний каркас.
import { createContext, useContext, useEffect, useState } from "react";

const PageContext = createContext(null);

export function PageProvider({ children }) {
  const [state, setState] = useState({ title: "", actions: null });
  return <PageContext.Provider value={{ ...state, setState }}>{children}</PageContext.Provider>;
}

export const usePage = () => useContext(PageContext);

/** Встановлює заголовок сторінки і кнопки дій у верхньому правому куті. */
export function usePageHeader(title, actions = null, deps = []) {
  const { setState } = useContext(PageContext);
  useEffect(() => {
    setState({ title, actions });
    document.title = `${title} — SprinterFlow`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, ...deps]);
}
