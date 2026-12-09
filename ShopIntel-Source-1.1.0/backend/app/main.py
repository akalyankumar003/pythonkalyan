"""ShopIntel REST API and optional built frontend, served on one local port."""
import os
from pathlib import Path
from contextlib import asynccontextmanager
from dotenv import load_dotenv
PROJECT_ROOT=Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT/'.env')
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError,OperationalError
from .database import Base,engine,SessionLocal
from .models import User
from .security import PRODUCTION,verify_password
from .seed import seed
from .core import router as core_router,UPLOAD_DIR
from .intelligence import router as intelligence_router

@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if os.getenv('SEED_DEMO','true').lower()=='true':seed(db)
        if PRODUCTION:
            admins=db.query(User).filter_by(role='admin').all()
            if not admins or any(verify_password('admin',admin.password_hash) for admin in admins):
                raise RuntimeError('Initialize an administrator and change the default administrator password before production.')
    yield

app=FastAPI(title='ShopIntel API',version='1.0.0',description='Academic demonstration. All payments and prices are simulated. Prices exclude category tax.',lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=os.getenv('CORS_ORIGINS','http://localhost:3000,http://127.0.0.1:3000').split(','),allow_credentials=False,allow_methods=['GET','POST','PUT','DELETE'],allow_headers=['Authorization','Content-Type'])
@app.middleware('http')
async def headers(request:Request,call_next):
    response=await call_next(request)
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['X-Frame-Options']='SAMEORIGIN'
    response.headers['Referrer-Policy']='strict-origin-when-cross-origin'
    if request.url.path.startswith('/api'):response.headers['Cache-Control']='no-store'
    return response
@app.exception_handler(IntegrityError)
async def conflict(request,exc):return JSONResponse(status_code=409,content={'detail':'This record conflicts with existing data. Refresh and retry.'})
@app.exception_handler(OperationalError)
async def busy(request,exc):return JSONResponse(status_code=503,content={'detail':'The database is temporarily busy. Please retry.'})
@app.get('/api/health')
def health():return {'status':'ok','app':'ShopIntel','mode':'academic demonstration','payments':'simulated'}
app.include_router(core_router,prefix='/api')
app.include_router(intelligence_router,prefix='/api')
app.mount('/uploads',StaticFiles(directory=UPLOAD_DIR),name='uploads')
@app.get('/{path:path}',include_in_schema=False)
def frontend(path:str):
    if path=='api' or path.startswith(('api/','docs/','openapi')):raise HTTPException(404,'API route not found.')
    dist=PROJECT_ROOT/'frontend'/'dist'
    if dist.exists():
        candidate=(dist/path).resolve()
        if candidate.is_relative_to(dist.resolve()) and candidate.is_file():return FileResponse(candidate)
        if '.' in path.rsplit('/',1)[-1]:raise HTTPException(404,'Asset not found.')
        return FileResponse(dist/'index.html')
    public=PROJECT_ROOT/'frontend'/'public'
    candidate=(public/path).resolve()
    if path.startswith('products/') and candidate.is_relative_to(public.resolve()) and candidate.is_file():return FileResponse(candidate)
    return {'message':'ShopIntel API is running. Start Vite or build the frontend with npm run build.','docs':'/docs'}
