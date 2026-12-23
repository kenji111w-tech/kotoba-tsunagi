# 曲の 作り方（オリジナル・サンプル素材なし・numpy で 合成）
元の 場所：/home/claude/ui-refresh/audio-src/（ここは 写し）
    python3 brain_tracks.py kotoba        # out/kotoba.wav
    ffmpeg -i out/kotoba.wav -ac 1 -c:a aac -b:a 56k -movflags +faststart ../../audio/kotoba.m4a
