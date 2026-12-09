/**
         * 动态菜单高亮逻辑：
         * 1. 监听左侧菜单点击，为当前选中的 <a> 链接添加 `active-link` 类。
         * 2. 监听页面滚动事件 (scroll)，根据页面当前视口停留在哪个 Section，动态切换左侧高亮。
         */
document.addEventListener('DOMContentLoaded', () => {

    const menuArray = [{ title: "HTML", link: "index.html" }, { title: "CSS", link: "css.html" }, { title: "JAVASCRIPT", link: "javascript.html" }];
    const sidebarLinks = document.querySelectorAll('.sidebar-link');
    const sections = document.querySelectorAll('.doc-section');
    const topNav = document.getElementById('top-nav');

    // render top nav
    let fileName = document.location.pathname.split("/").pop();
    for (let i in menuArray) {
        const link = document.createElement('a');
        link.href = menuArray[i].link;
        link.text = menuArray[i].title;
        if(fileName == menuArray[i].link) {
            link.classList.add('active');
        }
        topNav.appendChild(link);
    }

    // 1. 点击侧边栏链接时的处理
    sidebarLinks.forEach(link => {
        link.addEventListener('click', function () {
            // 移除所有链接的高亮样式
            sidebarLinks.forEach(l => l.classList.remove('active-link'));
            // 给当前点击的链接添加高亮
            this.classList.add('active-link');
        });
    });

    // 2. 页面滚动监听（滚动侦测 - Scrollspy）
    window.addEventListener('scroll', () => {
        let currentSectionId = '';

        // 遍历每个文档区域，计算当前滚动位置落在哪个 section 内
        sections.forEach(section => {
            const sectionTop = section.offsetTop - 120; // 扣除顶部 Navbar 的高度及缓冲
            const sectionHeight = section.offsetHeight;

            if (window.scrollY >= sectionTop && window.scrollY < sectionTop + sectionHeight) {
                currentSectionId = section.getAttribute('id');
            }
        });

        // 根据计算出的 currentSectionId 高亮左侧对应菜单
        if (currentSectionId) {
            sidebarLinks.forEach(link => {
                link.classList.remove('active-link');
                if (link.getAttribute('href') === `#${currentSectionId}`) {
                    link.classList.add('active-link');
                }
            });
        }
    });
});