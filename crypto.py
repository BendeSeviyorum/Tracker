from flask import Blueprint, jsonify, request
import requests
import openai
import os
from datetime import datetime, timedelta
import json

crypto_bp = Blueprint('crypto', __name__)

# CoinGecko API base URL
COINGECKO_BASE_URL = "https://api.coingecko.com/api/v3"

# OpenAI client setup
openai.api_key = os.getenv('OPENAI_API_KEY')
openai.api_base = os.getenv('OPENAI_API_BASE')

@crypto_bp.route('/coins/list', methods=['GET'])
def get_coins_list():
    """Desteklenen kripto paraların listesini getirir"""
    try:
        response = requests.get(f"{COINGECKO_BASE_URL}/coins/list")
        if response.status_code == 200:
            coins = response.json()
            # İlk 100 coin'i döndür (ücretsiz plan limiti için)
            return jsonify({"success": True, "data": coins[:100]})
        else:
            return jsonify({"success": False, "error": "API hatası"}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/coins/<coin_id>/price', methods=['GET'])
def get_coin_price(coin_id):
    """Belirli bir coin'in güncel fiyatını getirir"""
    try:
        vs_currency = request.args.get('vs_currency', 'usd')
        response = requests.get(
            f"{COINGECKO_BASE_URL}/simple/price",
            params={
                'ids': coin_id,
                'vs_currencies': vs_currency,
                'include_24hr_change': 'true',
                'include_24hr_vol': 'true',
                'include_market_cap': 'true'
            }
        )
        
        if response.status_code == 200:
            data = response.json()
            return jsonify({"success": True, "data": data})
        else:
            return jsonify({"success": False, "error": "Coin bulunamadı"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/coins/<coin_id>/chart', methods=['GET'])
def get_coin_chart(coin_id):
    """Belirli bir coin'in grafik verilerini getirir"""
    try:
        vs_currency = request.args.get('vs_currency', 'usd')
        days = request.args.get('days', '7')
        interval = request.args.get('interval', 'daily')
        
        response = requests.get(
            f"{COINGECKO_BASE_URL}/coins/{coin_id}/market_chart",
            params={
                'vs_currency': vs_currency,
                'days': days,
                'interval': interval
            }
        )
        
        if response.status_code == 200:
            data = response.json()
            return jsonify({"success": True, "data": data})
        else:
            return jsonify({"success": False, "error": "Grafik verisi bulunamadı"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/coins/<coin_id>/analyze', methods=['POST'])
def analyze_coin(coin_id):
    """Yapay zeka destekli coin analizi yapar"""
    try:
        # Coin verilerini al
        price_response = requests.get(
            f"{COINGECKO_BASE_URL}/simple/price",
            params={
                'ids': coin_id,
                'vs_currencies': 'usd',
                'include_24hr_change': 'true',
                'include_24hr_vol': 'true',
                'include_market_cap': 'true'
            }
        )
        
        # Grafik verilerini al (son 7 gün)
        chart_response = requests.get(
            f"{COINGECKO_BASE_URL}/coins/{coin_id}/market_chart",
            params={
                'vs_currency': 'usd',
                'days': '7',
                'interval': 'daily'
            }
        )
        
        if price_response.status_code != 200 or chart_response.status_code != 200:
            return jsonify({"success": False, "error": "Veri alınamadı"}), 500
        
        price_data = price_response.json()
        chart_data = chart_response.json()
        
        # Kullanıcıdan gelen analiz parametreleri
        request_data = request.get_json()
        time_frame = request_data.get('time_frame', '1h')
        analysis_type = request_data.get('analysis_type', 'general')
        
        # AI analizi için prompt hazırla
        prompt = f"""
        {coin_id} kripto parasının teknik analizini yap. İşte mevcut veriler:
        
        Güncel Fiyat: ${price_data[coin_id]['usd']}
        24 Saatlik Değişim: %{price_data[coin_id].get('usd_24h_change', 0):.2f}
        24 Saatlik Hacim: ${price_data[coin_id].get('usd_24h_vol', 0):,.0f}
        Piyasa Değeri: ${price_data[coin_id].get('usd_market_cap', 0):,.0f}
        
        Son 7 günün fiyat verileri: {chart_data['prices'][-7:]}
        
        Analiz türü: {analysis_type}
        Zaman dilimi: {time_frame}
        
        Lütfen aşağıdaki konularda analiz yap:
        1. Teknik analiz (trend, destek/direnç seviyeleri)
        2. {time_frame} zaman dilimi için AL/SAT/TUT önerisi
        3. Risk seviyesi değerlendirmesi
        4. Kısa vadeli fiyat hedefleri
        
        Yanıtını Türkçe olarak ver ve net önerilerde bulun.
        """
        
        # OpenAI API çağrısı
        client = openai.OpenAI()
        response = client.chat.completions.create(
            model="gpt-4",
            messages=[
                {"role": "system", "content": "Sen kripto para piyasalarında uzman bir teknik analistsin. Verilen verileri analiz ederek net ve pratik önerilerde bulunuyorsun."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=1000,
            temperature=0.7
        )
        
        analysis = response.choices[0].message.content
        
        return jsonify({
            "success": True,
            "data": {
                "coin_id": coin_id,
                "analysis": analysis,
                "price_data": price_data[coin_id],
                "timestamp": datetime.now().isoformat(),
                "time_frame": time_frame,
                "analysis_type": analysis_type
            }
        })
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/market/trending', methods=['GET'])
def get_trending():
    """Trend olan kripto paraları getirir"""
    try:
        response = requests.get(f"{COINGECKO_BASE_URL}/search/trending")
        if response.status_code == 200:
            data = response.json()
            return jsonify({"success": True, "data": data})
        else:
            return jsonify({"success": False, "error": "Trend verisi alınamadı"}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/market/global', methods=['GET'])
def get_global_market():
    """Global piyasa verilerini getirir"""
    try:
        response = requests.get(f"{COINGECKO_BASE_URL}/global")
        if response.status_code == 200:
            data = response.json()
            return jsonify({"success": True, "data": data})
        else:
            return jsonify({"success": False, "error": "Global veriler alınamadı"}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@crypto_bp.route('/portfolio/analyze', methods=['POST'])
def analyze_portfolio():
    """Portföy analizi yapar"""
    try:
        request_data = request.get_json()
        portfolio = request_data.get('portfolio', [])
        
        if not portfolio:
            return jsonify({"success": False, "error": "Portföy verisi gerekli"}), 400
        
        # Portföydeki coinlerin verilerini al
        coin_ids = [coin['id'] for coin in portfolio]
        coin_ids_str = ','.join(coin_ids)
        
        response = requests.get(
            f"{COINGECKO_BASE_URL}/simple/price",
            params={
                'ids': coin_ids_str,
                'vs_currencies': 'usd',
                'include_24hr_change': 'true',
                'include_market_cap': 'true'
            }
        )
        
        if response.status_code != 200:
            return jsonify({"success": False, "error": "Portföy verileri alınamadı"}), 500
        
        price_data = response.json()
        
        # Portföy analizi için prompt hazırla
        portfolio_info = []
        total_value = 0
        
        for coin in portfolio:
            coin_id = coin['id']
            amount = coin['amount']
            if coin_id in price_data:
                current_price = price_data[coin_id]['usd']
                value = amount * current_price
                total_value += value
                change_24h = price_data[coin_id].get('usd_24h_change', 0)
                
                portfolio_info.append({
                    'coin': coin_id,
                    'amount': amount,
                    'current_price': current_price,
                    'value': value,
                    'change_24h': change_24h
                })
        
        prompt = f"""
        Aşağıdaki kripto para portföyünü analiz et:
        
        Toplam Portföy Değeri: ${total_value:,.2f}
        
        Portföy Detayları:
        {json.dumps(portfolio_info, indent=2)}
        
        Lütfen aşağıdaki konularda analiz yap:
        1. Portföy çeşitlendirmesi değerlendirmesi
        2. Risk analizi
        3. Performans değerlendirmesi
        4. Rebalans önerileri
        5. Genel portföy stratejisi önerileri
        
        Yanıtını Türkçe olarak ver ve pratik önerilerde bulun.
        """
        
        # OpenAI API çağrısı
        client = openai.OpenAI()
        response = client.chat.completions.create(
            model="gpt-4",
            messages=[
                {"role": "system", "content": "Sen kripto para portföy yönetiminde uzman bir finansal danışmansın. Portföyleri analiz ederek risk yönetimi ve optimizasyon önerileri veriyorsun."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=1200,
            temperature=0.7
        )
        
        analysis = response.choices[0].message.content
        
        return jsonify({
            "success": True,
            "data": {
                "portfolio_analysis": analysis,
                "portfolio_value": total_value,
                "portfolio_details": portfolio_info,
                "timestamp": datetime.now().isoformat()
            }
        })
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

