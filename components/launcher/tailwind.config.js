/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        stark: {
          black: "#070A12",
          dark: "#0B0F1E",
          card: "#11162A",
          cardHover: "#171D35",
          gold: "#D4AF37",
          goldLight: "#FFD86B",
          goldDark: "#8C6A12",
          blue: "#0EA5E9",
          blueLight: "#38BDF8",
          blueDark: "#0C4A6E",
          cyan: "#06B6D4",
        }
      },
      fontFamily: {
        sans: ["Vazirmatn", "Inter", "system-ui", "sans-serif"],
        display: ["Orbitron", "Vazirmatn", "sans-serif"]
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(135deg, #D4AF37 0%, #FFD86B 50%, #D4AF37 100%)',
        'blue-gradient': 'linear-gradient(135deg, #0EA5E9 0%, #06B6D4 100%)',
        'stark-gradient': 'linear-gradient(135deg, #070A12 0%, #0B0F1E 50%, #0F1A33 100%)',
        'card-gradient': 'linear-gradient(135deg, rgba(212,175,55,0.08) 0%, rgba(14,165,233,0.08) 100%)'
      },
      boxShadow: {
        'gold': '0 0 20px rgba(212,175,55,0.35)',
        'blue': '0 0 20px rgba(14,165,233,0.35)',
        'stark': '0 10px 40px rgba(0,0,0,0.6)'
      },
      animation: {
        'pulse-gold': 'pulseGold 2s infinite',
        'float': 'float 6s ease-in-out infinite'
      },
      keyframes: {
        pulseGold: {
          '0%, 100%': { boxShadow: '0 0 15px rgba(212,175,55,0.4)' },
          '50%': { boxShadow: '0 0 30px rgba(212,175,55,0.7)' }
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' }
        }
      }
    },
  },
  plugins: [],
}
