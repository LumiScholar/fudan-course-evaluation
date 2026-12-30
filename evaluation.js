(async () => {
    if (window.pjRunning) {
        console.warn("已有脚本正在运行，请先停止旧版。");
        return;
    }

    window.pjRunning = true;
    window.pjStop = false;

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const options = ["完全同意", "基本同意"];

    const visible = el =>
        el.isConnected &&
        el.getClientRects().length > 0 &&
        getComputedStyle(el).visibility !== "hidden";

    // 获取未评教课程
    const getCards = () =>
        [...document.querySelectorAll('[data-action="评教"]')]
        .filter(el => visible(el) && el.textContent.includes("未评教"));

    // 获取当前问卷题目
    const getGroups = () => {
        const groups = new Map();

        document.querySelectorAll(
            'input[type="radio"][role="pj_form_radio"]'
        ).forEach(el => {
            if (!el.name || !el.closest("label")?.getClientRects().length) return;
            if (!groups.has(el.name)) groups.set(el.name, []);
            groups.get(el.name).push(el);
        });

        return groups;
    };

    // 动态等待页面元素
    const waitFor = async (fn, timeout = 15000) => {
        const start = Date.now();

        while (Date.now() - start < timeout && !window.pjStop) {
            const result = fn();
            if (result) return result;
            await sleep(200);
        }

        return null;
    };

    let finished = 0;

    try {
        while (!window.pjStop) {
            let remainingBefore = null;

            // 1. 自动打开第一份未评教问卷
            if (getGroups().size === 0) {
                const cards = getCards();

                if (!cards.length) {
                    console.log("没有剩余未评教课程。");
                    break;
                }

                remainingBefore = cards.length;

                console.log(`剩余未评教：${cards.length} 份`);
                console.log("打开课程：", cards[0].innerText);

                cards[0].click();
            }

            // 2. 等待20道题加载完成
            const groups = await waitFor(() => {
                const g = getGroups();
                return g.size === 20 ? g : null;
            });

            if (!groups) throw new Error("问卷加载异常");

            // 3. 随机填写完全同意或基本同意
            for (const items of groups.values()) {
                if (window.pjStop) break;
                if (items.some(el => el.checked)) continue;

                const option = options[
                    Math.floor(Math.random() * options.length)
                ];

                items.find(el =>
                    el.getAttribute("role-mc") === option
                )?.click();
            }

            if (window.pjStop) break;

            // 4. 检查20道题是否全部填写
            const completed = await waitFor(() =>
                [...getGroups().values()].filter(
                    items => items.some(el => el.checked)
                ).length === 20
            );

            if (!completed) throw new Error("问卷填写不完整");

            console.log("20/20 道题填写完成");

            // 5. 动态等待提交按钮
            const submit = await waitFor(() =>
                [...document.querySelectorAll('a[data-action="提交"]')]
                .find(visible)
            );

            if (!submit) throw new Error("等待提交按钮超时");
            if (window.pjStop) break;

            submit.click();

            console.log("已自动点击提交");

            // 6. 动态等待确认按钮
            const confirmBtn = await waitFor(() =>
                [...document.querySelectorAll(
                    'a.bh-dialog-btn.bh-bg-primary'
                )].find(el =>
                    visible(el) &&
                    el.textContent.trim() === "确定"
                )
            );

            if (!confirmBtn) throw new Error("等待确认按钮超时");
            if (window.pjStop) break;

            // 7. 自动点击确定
            confirmBtn.click();

            console.log("已自动点击确定，等待系统处理。");

            // 8. 等待问卷关闭
            const returned = await waitFor(
                () => getGroups().size === 0,
                20000
            );

            if (!returned) throw new Error("等待问卷关闭超时");

            await sleep(1000);

            // 9. 检查未评教数量是否减少
            if (remainingBefore !== null) {
                const decreased = await waitFor(
                    () => getCards().length === remainingBefore - 1
                );

                if (!decreased) {
                    throw new Error("未评教数量变化异常，停止循环");
                }
            }

            finished++;

            console.log(`本次已处理：${finished} 份问卷`);

            // 10. 继续处理下一份问卷
            await sleep(1000);
        }

    } catch (error) {
        console.warn("运行停止：", error.message);

    } finally {
        window.pjRunning = false;
        console.log(`脚本已停止，共处理 ${finished} 份问卷。`);
    }
})();
