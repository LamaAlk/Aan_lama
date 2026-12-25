#!/bin/bash
# النشر على Firebase من Cloud Shell: يجلب آخر نسخة مبنية (فرع gh-pages) وينشرها على مشروع aan-lama.
set -e
SITE=aan-lama
rm -rf ~/aan && mkdir -p ~/aan && cd ~/aan
git clone -q --depth 1 -b gh-pages https://github.com/LamaAlk/Aan_lama.git dist
rm -rf dist/.git
curl -fsSL https://raw.githubusercontent.com/LamaAlk/Aan_lama/main/firebase.json -o firebase.json
npx -y firebase-tools@latest deploy --only hosting --project "$SITE" --non-interactive
echo AAN-DEPLOYED
