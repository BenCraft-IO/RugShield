from shared.config import Settings
from database.store import Store
from apps.api.app import Api,create_fastapi_app
from services.portfolio.portfolio import PaperPortfolio
from services.wallet.wallet import WalletService
def build():
 s=Settings.from_env(); store=Store()
 wallets=WalletService(store,s.kek) if s.kek else None
 return create_fastapi_app(Api(store,s,wallets,PaperPortfolio(store)))
app=None
if __name__=="__main__":
 import uvicorn; uvicorn.run(build(),host="0.0.0.0",port=8000)
