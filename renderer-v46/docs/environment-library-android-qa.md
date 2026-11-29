# Gemini environments: physical Android QA

Production: https://golosovaya.matvejagutka589.workers.dev/environments

1. Open the production link in Chrome on a physical Android device; disable desktop mode.
2. Wait until the title changes from «Загрузка окружения…» and the environment tabs appear.
3. Test these scenes in order: «Советская улица», «Современный город», «Кабинет руководителя», «Сосновый лес», «Вокзал», «Зимняя тайга».
4. In every scene switch all camera presets and at least two lighting presets. Rotate and zoom the camera for 10–15 seconds.
5. Confirm there is no black canvas, frozen loading state, missing books, checkerboard or flat gravel, broken snow normals or failed HDR lighting.
6. Reload once and confirm the same first scene opens again without an integrity or JavaScript error.
7. Record a 20–30 second screen capture covering «Кабинет руководителя» (book GLB), «Современный город» or «Вокзал» (gravel PBR), and «Сосновый лес» (forest HDR).

PASS requires all six scenes to load and remain interactive. A black frame, permanent «Загрузка…», missing geometry or textures, tab crash or visible integrity error is FAIL.
