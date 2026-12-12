import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}","./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      ink:"#171a21", coal:"#171a21", appbg:"#eef1f6", accent:"#16a34a",
      leaf:{50:"#eaf7ee",100:"#d3efdc",500:"#22c55e",600:"#16a34a",700:"#15803d"},
      marigold:{400:"#f2b33d",500:"#e69a12"},
    },
    fontFamily: { sans: ["system-ui","-apple-system","Segoe UI","Roboto","Noto Sans","sans-serif"] },
    boxShadow: { card:"0 10px 30px rgba(23,26,33,0.08)", soft:"0 4px 16px rgba(23,26,33,0.06)" },
  }},
  plugins: [],
};
export default config;
