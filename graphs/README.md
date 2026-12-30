# Графи ComfyUI

Тут лежать рецепти, за якими студія малює. Кожен файл це граф ComfyUI, збережений через
**Export (API)**. Застосунок запускає їх через офіційний `@comfyorg/sdk`, однаково на Comfy Cloud і
на власному сервері: міняються лише адреса й ключ у `.env`.

| Граф          | Що робить                                                                      | Вхід              | Вихід                                |
| ------------- | ------------------------------------------------------------------------------ | ----------------- | ------------------------------------ |
| `cutout.json` | відділяє товар від тла                                                         | фото товару       | чорно-біла маска того самого розміру |
| `scene.json`  | малює сцену навколо товару, а для окремих картинок ще й домальовує 4:5 до 9:16 | PNG із прозорістю | PNG того самого розміру              |
| `clip.json`   | оживляє готову картинку                                                        | PNG із прозорістю | MP4, 81 кадр, 16 кадрів на секунду   |

## Домовленість про прозорість

Усі правила про те, чого моделі не можна чіпати, лежать в одному PNG:

- **колір** це те, що бачить модель;
- **непрозоре** це справжні пікселі, вони мають лишитися такими самими;
- **на чверть непрозорі** (рівень 64) це просвіти в товарі, лише для `clip.json`.

У звичайній сцені непрозорий товар, а прозорі тло й тінь. Коли домальовуємо 9:16, непрозора вся
готова картинка посередині. Для скла й для ролика з рухомою камерою непрозорого немає зовсім: усе
малює модель. Тому на п'ять режимів вистачає трьох графів, а який саме режим, вирішує
[canvas.ts](../src/server/canvas.ts).

**Навіщо позначати просвіти.** Коли картинка оживає, модель не знає, що товар стоїть, і домальовує
йому зайве: третю ніжку там, де їх дві, чи ще одну сумку під першою. Тому перші кроки, де вирішується,
що й куди рухається, `clip.json` рахує із закріпленим товаром (вузли 25–31). Самого силуету
виявилося замало: між стійками модель бачила тло й малювала там нове. Тепер закріплено все всередині
обрису товару, разом із просвітами (вузол 32), а справжні пікселі повертаються лише на сам товар
(вузол 33). Останні кроки рахуються вільно, тож плями навколо товару не видно.

Наприкінці граф сам кладе справжні пікселі поверх намальованого, а застосунок ще раз звіряє їх із
фото. Якщо не збіглися, файл не доходить до людини.

## Вузли, які знає застосунок

Він шукає їх за назвою (Title), тож назв міняти не можна. Решту графа можна.

| Назва             | Тип                      | Хто отримує                                                 |
| ----------------- | ------------------------ | ----------------------------------------------------------- |
| `image`           | LoadImage                | усі графи                                                   |
| `prompt`          | PrimitiveStringMultiline | `scene`, `clip`                                             |
| `seed`            | PrimitiveInt             | `scene`, `clip`                                             |
| `width`, `height` | PrimitiveInt             | `scene`, `clip`: розмір, на якому працює модель             |
| `margin`          | PrimitiveInt             | `scene`: на скільки пікселів модель заходить за край товару |
| `result`          | SaveImage або SaveVideo  | усі графи                                                   |

## Моделі

На сервері мають лежати всі ці файли, разом приблизно 69 ГБ. На Comfy Cloud вони вже є.

| Файл                                                          | Тека                 | Звідки                                                                                                    | Розмір  | Ліцензія   |
| ------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| `birefnet.safetensors`                                        | `background_removal` | [Comfy-Org/BiRefNet](https://huggingface.co/Comfy-Org/BiRefNet)                                           | 0,4 ГБ  | MIT        |
| `qwen_image_edit_2511_fp8mixed.safetensors`                   | `diffusion_models`   | [Comfy-Org/Qwen-Image-Edit](https://huggingface.co/Comfy-Org/Qwen-Image-Edit)                             | 20,5 ГБ | Apache 2.0 |
| `Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors` | `loras`              | [lightx2v/Qwen-Image-Edit-2511-Lightning](https://huggingface.co/lightx2v/Qwen-Image-Edit-2511-Lightning) | 0,8 ГБ  | Apache 2.0 |
| `qwen_2.5_vl_7b_fp8_scaled.safetensors`                       | `text_encoders`      | [Comfy-Org/Qwen-Image](https://huggingface.co/Comfy-Org/Qwen-Image)                                       | 9,4 ГБ  | Apache 2.0 |
| `qwen_image_vae.safetensors`                                  | `vae`                | там само                                                                                                  | 0,3 ГБ  | Apache 2.0 |
| `wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors`            | `diffusion_models`   | [Comfy-Org/Wan-2.2](https://huggingface.co/Comfy-Org/Wan-2.2)                                             | 14,3 ГБ | Apache 2.0 |
| `wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors`             | `diffusion_models`   | там само                                                                                                  | 14,3 ГБ | Apache 2.0 |
| `wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors`   | `loras`              | там само                                                                                                  | 1,2 ГБ  | Apache 2.0 |
| `wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors`    | `loras`              | там само                                                                                                  | 1,2 ГБ  | Apache 2.0 |
| `umt5_xxl_fp8_e4m3fn_scaled.safetensors`                      | `text_encoders`      | там само                                                                                                  | 6,7 ГБ  | Apache 2.0 |
| `wan_2.1_vae.safetensors`                                     | `vae`                | там само                                                                                                  | 0,3 ГБ  | Apache 2.0 |

Завантажити все одразу, у теці ComfyUI на сервері:

```sh
while read -r folder file; do
  wget -nv -c -P "models/$folder" "https://huggingface.co/$file" &
done <<'END'
background_removal Comfy-Org/BiRefNet/resolve/main/background_removal/birefnet.safetensors
diffusion_models Comfy-Org/Qwen-Image-Edit/resolve/main/split_files/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors
loras lightx2v/Qwen-Image-Edit-2511-Lightning/resolve/main/Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors
text_encoders Comfy-Org/Qwen-Image/resolve/main/split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors
vae Comfy-Org/Qwen-Image/resolve/main/split_files/vae/qwen_image_vae.safetensors
diffusion_models Comfy-Org/Wan-2.2/resolve/main/split_files/diffusion_models/wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors
diffusion_models Comfy-Org/Wan-2.2/resolve/main/split_files/diffusion_models/wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors
loras Comfy-Org/Wan-2.2/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors
loras Comfy-Org/Wan-2.2/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors
text_encoders Comfy-Org/Wan-2.2/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors
vae Comfy-Org/Wan-2.2/resolve/main/split_files/vae/wan_2.1_vae.safetensors
END
wait
```

Кожен готовий файл команда називає окремим рядком. Якщо завантаження обірвалося, запусти її ще
раз: готове вона пропустить, а решту докачає.

## Як змінити граф

1. Відкрий файл у ComfyUI: перетягни JSON на полотно.
2. Зміни що треба, спробуй на кількох товарах.
3. Збережи через **Export (API)** поверх старого файла.
4. Запусти `npx vitest run tests/graphs.test.ts`: він перевірить назви вузлів, зв'язки між ними й те,
   що кожну модель є і в таблиці, і в команді завантаження.

Версію рахувати не треба. Біля кожного файла в студії стоїть, наприклад, `scene:4f2a91c0`: це
відбиток вмісту графа, а сам старий граф лежить у git.

Усі вузли зараз вбудовані в ComfyUI. Сторонній вузол це чужий код на сервері, тож перш ніж додати
його, прочитай код і запиши тут, звідки він і яка в нього ліцензія.
