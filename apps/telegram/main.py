from shared.config import Settings
from database.store import Store
from apps.telegram.bot import TelegramCore,run_aiogram
if __name__=="__main__":
 s=Settings.from_env()
 if not s.telegram_bot_token: raise SystemExit("TELEGRAM_BOT_TOKEN missing")
 run_aiogram(TelegramCore(Store(),s),s.telegram_bot_token)
