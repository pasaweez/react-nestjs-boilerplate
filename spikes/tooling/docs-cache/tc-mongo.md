
<!doctype html>
<html lang="en" class="no-js">
  <head>
    
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      
      
      
        <link rel="canonical" href="https://node.testcontainers.org/modules/mongodb/">
      
      
        <link rel="prev" href="../mockserver/">
      
      
        <link rel="next" href="../mosquitto/">
      
      
        
      
      
      <link rel="icon" href="../../site/favicon.ico">
      <meta name="generator" content="mkdocs-1.6.1, mkdocs-material-9.8.2">
    
    
      
        <title>MongoDB - Testcontainers for NodeJS</title>
      
    
    
      <link rel="stylesheet" href="../../assets/stylesheets/main.57a0d79d.min.css">
      
        
        <link rel="stylesheet" href="../../assets/stylesheets/palette.fb2fffe2.min.css">
      
      


    
    
      
    
    
      
        
        
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Roboto:300,300i,400,400i,700,700i%7CRoboto+Mono:400,400i,700,700i&display=fallback">
        <style>:root{--md-text-font:"Roboto";--md-code-font:"Roboto Mono"}</style>
      
    
    
      <link rel="stylesheet" href="../../site/css/extra.css">
    
      <link rel="stylesheet" href="../../site/css/tc-header.css">
    
    <script>__md_scope=new URL("../..",location),__md_hash=e=>[...e].reduce(((e,_)=>(e<<5)-e+_.charCodeAt(0)),0),__md_get=(e,_=localStorage,t=__md_scope)=>JSON.parse(_.getItem(t.pathname+"."+e)),__md_set=(e,_,t=localStorage,a=__md_scope)=>{try{t.setItem(a.pathname+"."+e,JSON.stringify(_))}catch(e){}}</script>
    
<!-- Cloudflare Web Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "e44a95720257486eab94698a6b4c6ca6"}'></script><!-- End Cloudflare Web Analytics -->

    
<link href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600&display=swap" rel="stylesheet">
<script rel="text/javascript" src="/site/js/tc-header.js" defer></script>

  </head>
  
  
    
    
    
    
    
    <body dir="ltr" data-md-color-scheme="testcontainers" data-md-color-primary="indigo" data-md-color-accent="indigo">
  
    
    <input class="md-toggle" data-md-toggle="drawer" type="checkbox" id="__drawer" autocomplete="off">
    <input class="md-toggle" data-md-toggle="search" type="checkbox" id="__search" autocomplete="off">
    <label class="md-overlay" for="__drawer"></label>
    <div data-md-component="skip">
      
        
        <a href="#mongodb" class="md-skip">
          Skip to content
        </a>
      
    </div>
    <div data-md-component="announce">
      
    </div>
    
    
      <!--
  Copyright (c) 2016-2023 Martin Donath <martin.donath@squidfunk.com>

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to
  deal in the Software without restriction, including without limitation the
  rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
  sell copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
  IN THE SOFTWARE.
-->

<!-- Determine base classes -->


  



<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" style="display: none">
    <symbol id="icon-external" viewBox="0 0 15 17" width="15" height="17" fill="currentColor">
        <path  d="M9.334 1.254a.999.999 0 1 0 0 2h1.584l-5.29 5.293a1.002 1.002 0 0 0 1.415 1.416l5.29-5.294v1.585a.999.999 0 1 0 2 0v-4c0-.553-.446-1-1-1h-4Zm-6.5 1a2.5 2.5 0 0 0-2.5 2.5v8a2.5 2.5 0 0 0 2.5 2.5h8a2.5 2.5 0 0 0 2.5-2.5v-2.5a.999.999 0 1 0-2 0v2.5c0 .275-.226.5-.5.5h-8a.501.501 0 0 1-.5-.5v-8c0-.275.224-.5.5-.5h2.5a.999.999 0 1 0 0-2h-2.5Z" />
    </symbol>
    <symbol id="icon-caret" width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
        <path d="M.487 2.157a1.662 1.662 0 0 1 2.357 0L5 4.313l2.156-2.156a1.657 1.657 0 0 1 2.354 0 1.657 1.657 0 0 1 0 2.354L6.177 7.847a1.66 1.66 0 0 1-1.815.36 1.658 1.658 0 0 1-.54-.361L.487 4.51a1.66 1.66 0 0 1 .001-2.353Z" />
    </symbol>
    <symbol id="icon-slack" class="icon-slack" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M8.76.06a2.392 2.392 0 0 0-2.207 3.309A2.392 2.392 0 0 0 8.76 4.847h2.39V2.453A2.392 2.392 0 0 0 8.76.06Zm0 6.384H2.39A2.392 2.392 0 0 0 .18 9.753a2.392 2.392 0 0 0 2.208 1.479h6.372a2.391 2.391 0 0 0 2.208-3.31 2.39 2.39 0 0 0-2.208-1.478ZM23.893 8.837a2.392 2.392 0 0 0-3.304-2.21 2.392 2.392 0 0 0-1.474 2.21v2.395h2.39a2.391 2.391 0 0 0 2.388-2.395Zm-6.371 0V2.453a2.39 2.39 0 1 0-4.779 0v6.384a2.39 2.39 0 1 0 4.779 0ZM15.133 24a2.391 2.391 0 0 0 2.389-2.394 2.39 2.39 0 0 0-2.39-2.394h-2.389v2.394A2.39 2.39 0 0 0 15.133 24Zm0-6.384h6.371a2.39 2.39 0 0 0 2.39-2.394 2.392 2.392 0 0 0-2.39-2.394h-6.372a2.391 2.391 0 0 0-2.389 2.394 2.39 2.39 0 0 0 2.39 2.394ZM0 15.222a2.391 2.391 0 0 0 4.08 1.691 2.391 2.391 0 0 0 .699-1.691v-2.394h-2.39A2.392 2.392 0 0 0 0 15.222m6.372 0v6.384a2.391 2.391 0 0 0 3.304 2.211 2.39 2.39 0 0 0 1.474-2.211v-6.384a2.392 2.392 0 0 0-2.39-2.394 2.391 2.391 0 0 0-2.388 2.394" />
    </symbol>
    <symbol id="icon-github" class="icon-github" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57C20.565 21.795 24 17.295 24 12c0-6.63-5.37-12-12-12Z" />
    </symbol>
</svg>
<header id="site-header">
    <div class="brand">
        <a href="https://testcontainers.com/" class="logo">
            <img src="/site/testcontainers-logo.svg" alt="Testcontainers" width="183" height="48"/>
        </a>
        <button id="mobile-menu-toggle">
            Menu
            <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <rect y="22" width="30" height="4" rx="2"/>
                <rect y="13" width="30" height="4" rx="2"/>
                <rect y="4" width="30" height="4" rx="2"/>
            </svg>        
        </button>
    </div>
    <nav>
        <ul class="menu">
            
                
                    <li class="menu-item">
                        <a href="https://testcontainers.com/desktop/">
                            
                            Desktop <span class="badge rounded-pill">NEW</span>
                        </a>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://testcontainers.com/cloud/">
                            
                            Cloud
                        </a>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://testcontainers.com/getting-started/">
                            
                            Getting Started
                        </a>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://testcontainers.com/guides/">
                            
                            Guides
                        </a>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://testcontainers.com/modules/">
                            
                            Modules
                        </a>
                    </li>
                
            
                
                    <li class="menu-item has-children">
                        <button>
                            Docs
                            <svg class="icon-caret" width="10" height="10" viewBox="0 0 10 10">
                                <use href="#icon-caret"></use>
                            </svg>
                        </button>
                        <ul class="menu-dropdown">
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://java.testcontainers.org/" target="_blank">
                                        
                                            <img src="/site/language-logos/java.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Java
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://golang.testcontainers.org/" target="_blank">
                                        
                                            <img src="/site/language-logos/go.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Go
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://dotnet.testcontainers.org/" target="_blank">
                                        
                                            <img src="/site/language-logos/dotnet.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for .NET
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://node.testcontainers.org/" >
                                        
                                            <img src="/site/language-logos/nodejs.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Node.js
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://testcontainers-python.readthedocs.io/en/latest/" target="_blank">
                                        
                                            <img src="/site/language-logos/python.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Python
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://rust.testcontainers.org/" target="_blank">
                                        
                                            <img src="/site/language-logos/rust.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Rust
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://github.com/testcontainers/testcontainers-ruby" target="_blank">
                                        
                                            <img src="/site/language-logos/ruby.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Ruby
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://php.testcontainers.org/" target="_blank">
                                        
                                            <img src="/site/language-logos/php.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for PHP
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://github.com/testcontainers/testcontainers-hs" target="_blank">
                                        
                                            <img src="/site/language-logos/haskell.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Haskell
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://cljdoc.org/d/clj-test-containers/clj-test-containers/" target="_blank">
                                        
                                            <img src="/site/language-logos/clojure.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Clojure
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://github.com/testcontainers/testcontainers-elixir" target="_blank">
                                        
                                            <img src="/site/language-logos/elixir.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Elixir
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://github.com/testcontainers/testcontainers-scala/" target="_blank">
                                        
                                            <img src="/site/language-logos/scala.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers for Scala
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                                <li class="menu-dropdown-item">
                                    <a href="https://github.com/testcontainers/testcontainers-native" target="_blank">
                                        
                                            <img src="/site/language-logos/c.svg" alt="" width="24" height="24"/>
                                        
                                        Testcontainers Native (C/C++)
                                        
                                            <svg class="icon-external" width="15" height="17" viewBox="0 0 15 17" aria-hidden="true" focusable="false">
                                                <use href="#icon-external"></use>
                                            </svg>
                                        
                                    </a>   
                                </li>
                            
                        </ul>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://slack.testcontainers.org/">
                            
                                <svg class="icon-slack" width="24" height="24" viewBox="0 0 24 24">
                                    <use href="#icon-slack"></use>
                                </svg>
                            
                            Slack
                        </a>
                    </li>
                
            
                
                    <li class="menu-item">
                        <a href="https://github.com/testcontainers">
                            
                                <svg class="icon-github" width="24" height="24" viewBox="0 0 24 24">
                                    <use href="#icon-github"></use>
                                </svg>
                            
                            GitHub
                        </a>
                    </li>
                
            
        </ul>
    </nav>
</header>

<!-- Header -->
<header class="md-header md-header--shadow" data-md-component="header">
  <nav
    class="md-header__inner md-grid"
    aria-label="Header"
  >
  
    <!-- Button to open drawer -->
    <label class="md-header__button md-icon" for="__drawer">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z"/></svg>
    </label>

    <!-- Header title -->
    <div class="md-header__title" data-md-component="header-title">
      <div class="md-header__ellipsis">
        <div class="md-header__topic">
            <a href="../..">
                <span class="md-ellipsis">
                    Testcontainers for NodeJS
                </span>
            </a>
        </div>
      </div>
    </div>

    <!-- Color palette -->
    
      
    

    <!-- Site language selector -->
    

    <!-- Button to open search modal -->
    
      <label class="md-header__button md-icon" for="__search">
        
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9.5 3A6.5 6.5 0 0 1 16 9.5c0 1.61-.59 3.09-1.56 4.23l.27.27h.79l5 5-1.5 1.5-5-5v-.79l-.27-.27A6.52 6.52 0 0 1 9.5 16 6.5 6.5 0 0 1 3 9.5 6.5 6.5 0 0 1 9.5 3m0 2C7 5 5 7 5 9.5S7 14 9.5 14 14 12 14 9.5 12 5 9.5 5"/></svg>
      </label>

      <!-- Search interface -->
      <div class="md-search" data-md-component="search" role="dialog">
  <label class="md-search__overlay" for="__search"></label>
  <div class="md-search__inner" role="search">
    <form class="md-search__form" name="search">
      <input type="text" class="md-search__input" name="query" aria-label="Search" placeholder="Search" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" data-md-component="search-query" required>
      <label class="md-search__icon md-icon" for="__search">
        
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9.5 3A6.5 6.5 0 0 1 16 9.5c0 1.61-.59 3.09-1.56 4.23l.27.27h.79l5 5-1.5 1.5-5-5v-.79l-.27-.27A6.52 6.52 0 0 1 9.5 16 6.5 6.5 0 0 1 3 9.5 6.5 6.5 0 0 1 9.5 3m0 2C7 5 5 7 5 9.5S7 14 9.5 14 14 12 14 9.5 12 5 9.5 5"/></svg>
        
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20 11v2H8l5.5 5.5-1.42 1.42L4.16 12l7.92-7.92L13.5 5.5 8 11z"/></svg>
      </label>
      <nav class="md-search__options" aria-label="Search">
        
        <button type="reset" class="md-search__icon md-icon" title="Clear" aria-label="Clear" tabindex="-1">
          
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
        </button>
      </nav>
      
    </form>
    <div class="md-search__output">
      <div class="md-search__scrollwrap" tabindex="0" data-md-scrollfix>
        <div class="md-search-result" data-md-component="search-result">
          <div class="md-search-result__meta">
            Initializing search
          </div>
          <ol class="md-search-result__list" role="presentation"></ol>
        </div>
      </div>
    </div>
  </div>
</div>
    

    <!-- Repository information -->
    
      <div class="md-header__source">
        <a href="https://github.com/testcontainers/testcontainers-node" title="Go to repository" class="md-source" data-md-component="source">
  <div class="md-source__icon md-icon">
    
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><!--! Font Awesome Free 7.1.0 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License) Copyright 2025 Fonticons, Inc.--><path d="M439.6 236.1 244 40.5c-5.4-5.5-12.8-8.5-20.4-8.5s-15 3-20.4 8.4L162.5 81l51.5 51.5c27.1-9.1 52.7 16.8 43.4 43.7l49.7 49.7c34.2-11.8 61.2 31 35.5 56.7-26.5 26.5-70.2-2.9-56-37.3L240.3 199v121.9c25.3 12.5 22.3 41.8 9.1 55-6.4 6.4-15.2 10.1-24.3 10.1s-17.8-3.6-24.3-10.1c-17.6-17.6-11.1-46.9 11.2-56v-123c-20.8-8.5-24.6-30.7-18.6-45L142.6 101 8.5 235.1C3 240.6 0 247.9 0 255.5s3 15 8.5 20.4l195.6 195.7c5.4 5.4 12.7 8.4 20.4 8.4s15-3 20.4-8.4l194.7-194.7c5.4-5.4 8.4-12.8 8.4-20.4s-3-15-8.4-20.4"/></svg>
  </div>
  <div class="md-source__repository">
    testcontainers-node
  </div>
</a>
      </div>
    
  </nav>

  <!-- Navigation tabs (sticky) -->
  
</header>
    
    <div class="md-container" data-md-component="container">
      
      
        
          
        
      
      <main class="md-main" data-md-component="main">
        <div class="md-main__inner md-grid">
          
            
              
              <div class="md-sidebar md-sidebar--primary" data-md-component="sidebar" data-md-type="navigation" >
                <div class="md-sidebar__scrollwrap">
                  <div class="md-sidebar__inner">
                    <!--
  Copyright (c) 2016-2023 Martin Donath <martin.donath@squidfunk.com>
  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to
  deal in the Software without restriction, including without limitation the
  rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
  sell copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:
  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
  IN THE SOFTWARE.
-->

<!-- Determine class according to configuration -->





<!-- Main navigation -->
<nav class="md-nav md-nav--primary" aria-label="Navigation" data-md-level="0">

  <!-- Site title -->
  <label class="md-nav__title" for="__drawer">
    Content
  </label>

  <!-- Repository information -->
  
  <div class="md-nav__source">
    <a href="https://github.com/testcontainers/testcontainers-node" title="Go to repository" class="md-source" data-md-component="source">
  <div class="md-source__icon md-icon">
    
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><!--! Font Awesome Free 7.1.0 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License) Copyright 2025 Fonticons, Inc.--><path d="M439.6 236.1 244 40.5c-5.4-5.5-12.8-8.5-20.4-8.5s-15 3-20.4 8.4L162.5 81l51.5 51.5c27.1-9.1 52.7 16.8 43.4 43.7l49.7 49.7c34.2-11.8 61.2 31 35.5 56.7-26.5 26.5-70.2-2.9-56-37.3L240.3 199v121.9c25.3 12.5 22.3 41.8 9.1 55-6.4 6.4-15.2 10.1-24.3 10.1s-17.8-3.6-24.3-10.1c-17.6-17.6-11.1-46.9 11.2-56v-123c-20.8-8.5-24.6-30.7-18.6-45L142.6 101 8.5 235.1C3 240.6 0 247.9 0 255.5s3 15 8.5 20.4l195.6 195.7c5.4 5.4 12.7 8.4 20.4 8.4s15-3 20.4-8.4l194.7-194.7c5.4-5.4 8.4-12.8 8.4-20.4s-3-15-8.4-20.4"/></svg>
  </div>
  <div class="md-source__repository">
    testcontainers-node
  </div>
</a>
  </div>
  

  <!-- Render item list -->
  <ul class="md-nav__list" data-md-scrollfix>
    
    
    
  
  
  
  
    <li class="md-nav__item">
      <a href="../.." class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Home
  

    
  </span>
  
  

      </a>
    </li>
  

    
    
    
  
  
  
  
    
    
    
    
    
    <li class="md-nav__item md-nav__item--nested">
      
        
        
        <input class="md-nav__toggle md-toggle " type="checkbox" id="__nav_2" >
        
          
          <label class="md-nav__link" for="__nav_2" id="__nav_2_label" tabindex="0">
            
  
  
  <span class="md-ellipsis">
    
  
    Quickstart
  

    
  </span>
  
  

            <span class="md-nav__icon md-icon"></span>
          </label>
        
        <nav class="md-nav" data-md-level="1" aria-labelledby="__nav_2_label" aria-expanded="false">
          <label class="md-nav__title" for="__nav_2">
            <span class="md-nav__icon md-icon"></span>
            
  
    Quickstart
  

          </label>
          <ul class="md-nav__list" data-md-scrollfix>
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../quickstart/install/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Install
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../quickstart/usage/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Usage
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../quickstart/global-setup/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Global setup
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../quickstart/logging/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Logging
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
          </ul>
        </nav>
      
    </li>
  

    
    
    
  
  
  
  
    <li class="md-nav__item">
      <a href="../../supported-container-runtimes/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Supported container runtimes
  

    
  </span>
  
  

      </a>
    </li>
  

    
    
    
  
  
  
  
    
    
    
    
    
    <li class="md-nav__item md-nav__item--nested">
      
        
        
        <input class="md-nav__toggle md-toggle " type="checkbox" id="__nav_4" >
        
          
          <label class="md-nav__link" for="__nav_4" id="__nav_4_label" tabindex="0">
            
  
  
  <span class="md-ellipsis">
    
  
    Features
  

    
  </span>
  
  

            <span class="md-nav__icon md-icon"></span>
          </label>
        
        <nav class="md-nav" data-md-level="1" aria-labelledby="__nav_4_label" aria-expanded="false">
          <label class="md-nav__title" for="__nav_4">
            <span class="md-nav__icon md-icon"></span>
            
  
    Features
  

          </label>
          <ul class="md-nav__list" data-md-scrollfix>
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/containers/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Containers
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/images/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Images
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/networking/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Networking
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/compose/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Compose
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/wait-strategies/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Wait strategies
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../../features/advanced/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Advanced
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
          </ul>
        </nav>
      
    </li>
  

    
    
    
  
  
    
  
  
  
    
    
    
    
    
    <li class="md-nav__item md-nav__item--active md-nav__item--nested">
      
        
        
        <input class="md-nav__toggle md-toggle " type="checkbox" id="__nav_5" checked>
        
          
          <label class="md-nav__link" for="__nav_5" id="__nav_5_label" tabindex="0">
            
  
  
  <span class="md-ellipsis">
    
  
    Modules
  

    
  </span>
  
  

            <span class="md-nav__icon md-icon"></span>
          </label>
        
        <nav class="md-nav" data-md-level="1" aria-labelledby="__nav_5_label" aria-expanded="true">
          <label class="md-nav__title" for="__nav_5">
            <span class="md-nav__icon md-icon"></span>
            
  
    Modules
  

          </label>
          <ul class="md-nav__list" data-md-scrollfix>
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../arangodb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    ArangoDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../azureservicebus/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Azure Service Bus
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../azurite/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Azurite
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../cassandra/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Cassandra
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../chromadb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    ChromaDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../clickhouse/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    ClickHouse
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../cockroachdb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    CockroachDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../cosmosdb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    CosmosDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../couchbase/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Couchbase
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../couchdb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    CouchDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../elasticsearch/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Elasticsearch
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../etcd/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Etcd
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../gcloud/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    GCloud
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../hivemq/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    HiveMQ
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../influxdb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    InfluxDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../k3s/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    K3s
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../kafka/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Kafka
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../kurrentdb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    KurrentDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../localstack/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Localstack
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../mariadb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    MariaDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../minio/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    MinIO
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../mockserver/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Mockserver
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
    
  
  
  
    <li class="md-nav__item md-nav__item--active">
      
      <input class="md-nav__toggle md-toggle" type="checkbox" id="__toc">
      
      
        
      
      
        <label class="md-nav__link md-nav__link--active" for="__toc">
          
  
  
  <span class="md-ellipsis">
    
  
    MongoDB
  

    
  </span>
  
  

          <span class="md-nav__icon md-icon"></span>
        </label>
      
      <a href="./" class="md-nav__link md-nav__link--active">
        
  
  
  <span class="md-ellipsis">
    
  
    MongoDB
  

    
  </span>
  
  

      </a>
      
        

<nav class="md-nav md-nav--secondary" aria-label="Table of contents">
  
  
  
    
  
  
    <label class="md-nav__title" for="__toc">
      <span class="md-nav__icon md-icon"></span>
      Table of contents
    </label>
    <ul class="md-nav__list" data-md-component="toc" data-md-scrollfix>
      
        <li class="md-nav__item">
  <a href="#install" class="md-nav__link">
    <span class="md-ellipsis">
      
        Install
      
    </span>
  </a>
  
</li>
      
        <li class="md-nav__item">
  <a href="#mongodbcontainer" class="md-nav__link">
    <span class="md-ellipsis">
      
        MongoDBContainer
      
    </span>
  </a>
  
    <nav class="md-nav" aria-label="MongoDBContainer">
      <ul class="md-nav__list">
        
          <li class="md-nav__item">
  <a href="#execute-a-query" class="md-nav__link">
    <span class="md-ellipsis">
      
        Execute a query
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#with-credentials" class="md-nav__link">
    <span class="md-ellipsis">
      
        With credentials
      
    </span>
  </a>
  
</li>
        
      </ul>
    </nav>
  
</li>
      
        <li class="md-nav__item">
  <a href="#mongodbatlaslocalcontainer" class="md-nav__link">
    <span class="md-ellipsis">
      
        MongoDBAtlasLocalContainer
      
    </span>
  </a>
  
    <nav class="md-nav" aria-label="MongoDBAtlasLocalContainer">
      <ul class="md-nav__list">
        
          <li class="md-nav__item">
  <a href="#get-a-connection-string" class="md-nav__link">
    <span class="md-ellipsis">
      
        Get a connection string
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#get-a-database-connection-string" class="md-nav__link">
    <span class="md-ellipsis">
      
        Get a database connection string
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#connect-with-credentials" class="md-nav__link">
    <span class="md-ellipsis">
      
        Connect with credentials
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#create-an-atlas-search-index-and-search-it" class="md-nav__link">
    <span class="md-ellipsis">
      
        Create an Atlas Search index and search it
      
    </span>
  </a>
  
</li>
        
      </ul>
    </nav>
  
</li>
      
    </ul>
  
</nav>
      
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../mosquitto/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Mosquitto
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../mssqlserver/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    MSSQLServer
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../mysql/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    MySQL
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../nats/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Nats
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../neo4j/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Neo4J
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../ollama/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Ollama
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../opensearch/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    OpenSearch
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../oraclefree/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Oracle Free
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../postgresql/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    PostgreSQL
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../qdrant/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Qdrant
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../rabbitmq/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    RabbitMQ
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../redis/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Redis
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../redpanda/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Redpanda
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../s3mock/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    S3Mock
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../scylladb/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    ScyllaDB
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../selenium/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Selenium
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../toxiproxy/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    ToxiProxy
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../valkey/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Valkey
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../vault/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Vault
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
              
                
  
  
  
  
    <li class="md-nav__item">
      <a href="../weaviate/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Weaviate
  

    
  </span>
  
  

      </a>
    </li>
  

              
            
          </ul>
        </nav>
      
    </li>
  

    
    
    
  
  
  
  
    <li class="md-nav__item">
      <a href="../../configuration/" class="md-nav__link">
        
  
  
  <span class="md-ellipsis">
    
  
    Configuration
  

    
  </span>
  
  

      </a>
    </li>
  

    
    <li class="community-callout-wrapper">
      <div class="community-callout">
        <h2>Join the community</h2>
        <ul>
          <li>
            <a href="https://slack.testcontainers.org/" target="_blank">
              <img src="/site/community-logos/slack.svg" alt="Slack" width="30" height="31">
            </a>
          </li>
          <li>
            <a href="https://github.com/testcontainers" target="_blank">
              <img src="/site/community-logos/github.svg" alt="GitHub" width="30" height="31">
            </a>
          </li>
          <li>
            <a href="https://stackoverflow.com/questions/tagged/testcontainers" target="_blank">
              <img src="/site/community-logos/stackoverflow.svg" alt="StackOverflow" width="26" height="31">
            </a>
          </li>
          <li>
            <a href="https://twitter.com/testcontainers" target="_blank">
              <img src="/site/community-logos/twitter.svg" alt="Twitter" width="37" height="31">
            </a>
          </li>
        </ul>
      </div>
    </li>
  </ul>
</nav>
                  </div>
                </div>
              </div>
            
            
              
              <div class="md-sidebar md-sidebar--secondary" data-md-component="sidebar" data-md-type="toc" >
                <div class="md-sidebar__scrollwrap">
                  <div class="md-sidebar__inner">
                    

<nav class="md-nav md-nav--secondary" aria-label="Table of contents">
  
  
  
    
  
  
    <label class="md-nav__title" for="__toc">
      <span class="md-nav__icon md-icon"></span>
      Table of contents
    </label>
    <ul class="md-nav__list" data-md-component="toc" data-md-scrollfix>
      
        <li class="md-nav__item">
  <a href="#install" class="md-nav__link">
    <span class="md-ellipsis">
      
        Install
      
    </span>
  </a>
  
</li>
      
        <li class="md-nav__item">
  <a href="#mongodbcontainer" class="md-nav__link">
    <span class="md-ellipsis">
      
        MongoDBContainer
      
    </span>
  </a>
  
    <nav class="md-nav" aria-label="MongoDBContainer">
      <ul class="md-nav__list">
        
          <li class="md-nav__item">
  <a href="#execute-a-query" class="md-nav__link">
    <span class="md-ellipsis">
      
        Execute a query
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#with-credentials" class="md-nav__link">
    <span class="md-ellipsis">
      
        With credentials
      
    </span>
  </a>
  
</li>
        
      </ul>
    </nav>
  
</li>
      
        <li class="md-nav__item">
  <a href="#mongodbatlaslocalcontainer" class="md-nav__link">
    <span class="md-ellipsis">
      
        MongoDBAtlasLocalContainer
      
    </span>
  </a>
  
    <nav class="md-nav" aria-label="MongoDBAtlasLocalContainer">
      <ul class="md-nav__list">
        
          <li class="md-nav__item">
  <a href="#get-a-connection-string" class="md-nav__link">
    <span class="md-ellipsis">
      
        Get a connection string
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#get-a-database-connection-string" class="md-nav__link">
    <span class="md-ellipsis">
      
        Get a database connection string
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#connect-with-credentials" class="md-nav__link">
    <span class="md-ellipsis">
      
        Connect with credentials
      
    </span>
  </a>
  
</li>
        
          <li class="md-nav__item">
  <a href="#create-an-atlas-search-index-and-search-it" class="md-nav__link">
    <span class="md-ellipsis">
      
        Create an Atlas Search index and search it
      
    </span>
  </a>
  
</li>
        
      </ul>
    </nav>
  
</li>
      
    </ul>
  
</nav>
                  </div>
                </div>
              </div>
            
          
          
            <div class="md-content" data-md-component="content">
              
              <article class="md-content__inner md-typeset">
                
                  


  
  


<h1 id="mongodb">MongoDB<a class="headerlink" href="#mongodb" title="Permanent link">&para;</a></h1>
<h2 id="install">Install<a class="headerlink" href="#install" title="Permanent link">&para;</a></h2>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal">1</span></pre></div></td><td class="code"><div><pre><span></span><code>npm<span class="w"> </span>install<span class="w"> </span>@testcontainers/mongodb<span class="w"> </span>--save-dev
</code></pre></div></td></tr></table></div>
<h2 id="mongodbcontainer">MongoDBContainer<a class="headerlink" href="#mongodbcontainer" title="Permanent link">&para;</a></h2>
<p>These examples use the following libraries:</p>
<ul>
<li><a href="https://www.npmjs.com/package/mongoose">mongoose</a><div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal">1</span></pre></div></td><td class="code"><div><pre><span></span><code>npm install mongoose
</code></pre></div></td></tr></table></div>
</li>
</ul>
<p>Choose an image from the <a href="https://hub.docker.com/_/mongo">container registry</a> and substitute <code>IMAGE</code>.</p>
<h3 id="execute-a-query">Execute a query<a class="headerlink" href="#execute-a-query" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal"> 1</span>
<span class="normal"> 2</span>
<span class="normal"> 3</span>
<span class="normal"> 4</span>
<span class="normal"> 5</span>
<span class="normal"> 6</span>
<span class="normal"> 7</span>
<span class="normal"> 8</span>
<span class="normal"> 9</span>
<span class="normal">10</span>
<span class="normal">11</span>
<span class="normal">12</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">).</span><span class="nx">start</span><span class="p">();</span>

<span class="kd">const</span><span class="w"> </span><span class="nx">db</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="nx">mongoose</span><span class="p">.</span><span class="nx">createConnection</span><span class="p">(</span><span class="nx">container</span><span class="p">.</span><span class="nx">getConnectionString</span><span class="p">(),</span><span class="w"> </span><span class="p">{</span><span class="w"> </span><span class="nx">directConnection</span><span class="o">:</span><span class="w"> </span><span class="kt">true</span><span class="w"> </span><span class="p">}).</span><span class="nx">asPromise</span><span class="p">();</span>

<span class="kd">const</span><span class="w"> </span><span class="nx">obj</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="p">{</span><span class="w"> </span><span class="nx">value</span><span class="o">:</span><span class="w"> </span><span class="kt">1</span><span class="w"> </span><span class="p">};</span>
<span class="kd">const</span><span class="w"> </span><span class="nx">collection</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="nx">db</span><span class="p">.</span><span class="nx">collection</span><span class="p">(</span><span class="s2">"test"</span><span class="p">);</span>
<span class="k">await</span><span class="w"> </span><span class="nx">collection</span><span class="p">.</span><span class="nx">insertOne</span><span class="p">(</span><span class="nx">obj</span><span class="p">);</span>

<span class="kd">const</span><span class="w"> </span><span class="nx">result</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="nx">collection</span><span class="p">.</span><span class="nx">findOne</span><span class="p">({</span><span class="w"> </span><span class="nx">value</span><span class="o">:</span><span class="w"> </span><span class="kt">1</span><span class="w"> </span><span class="p">});</span>
<span class="nx">expect</span><span class="p">(</span><span class="nx">result</span><span class="p">).</span><span class="nx">toEqual</span><span class="p">(</span><span class="nx">obj</span><span class="p">);</span>

<span class="k">await</span><span class="w"> </span><span class="nx">db</span><span class="p">.</span><span class="nx">close</span><span class="p">();</span>
</code></pre></div></td></tr></table></div>
<h3 id="with-credentials">With credentials<a class="headerlink" href="#with-credentials" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal">1</span>
<span class="normal">2</span>
<span class="normal">3</span>
<span class="normal">4</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withUsername</span><span class="p">(</span><span class="s2">"customUsername"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withPassword</span><span class="p">(</span><span class="s2">"customPassword"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">start</span><span class="p">();</span>
</code></pre></div></td></tr></table></div>
<h2 id="mongodbatlaslocalcontainer">MongoDBAtlasLocalContainer<a class="headerlink" href="#mongodbatlaslocalcontainer" title="Permanent link">&para;</a></h2>
<p>The MongoDB Atlas Local image combines the MongoDB database engine with MongoT for Atlas Search.</p>
<p>Choose an image from the <a href="https://hub.docker.com/r/mongodb/mongodb-atlas-local">container registry</a> and substitute <code>IMAGE</code>.
The connection string returned by <code>getConnectionString()</code> does not include <code>directConnection=true</code>; pass <code>directConnection: true</code> to your MongoDB client options instead.</p>
<h3 id="get-a-connection-string">Get a connection string<a class="headerlink" href="#get-a-connection-string" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal"> 1</span>
<span class="normal"> 2</span>
<span class="normal"> 3</span>
<span class="normal"> 4</span>
<span class="normal"> 5</span>
<span class="normal"> 6</span>
<span class="normal"> 7</span>
<span class="normal"> 8</span>
<span class="normal"> 9</span>
<span class="normal">10</span>
<span class="normal">11</span>
<span class="normal">12</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">).</span><span class="nx">start</span><span class="p">();</span>

<span class="err">⋯</span>

<span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">).</span><span class="nx">start</span><span class="p">();</span>

<span class="err">⋯</span>

<span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withUsername</span><span class="p">(</span><span class="s2">"customUsername"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withPassword</span><span class="p">(</span><span class="s2">"customPassword"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">start</span><span class="p">();</span>
</code></pre></div></td></tr></table></div>
<h3 id="get-a-database-connection-string">Get a database connection string<a class="headerlink" href="#get-a-database-connection-string" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal">1</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">).</span><span class="nx">start</span><span class="p">();</span>
</code></pre></div></td></tr></table></div>
<h3 id="connect-with-credentials">Connect with credentials<a class="headerlink" href="#connect-with-credentials" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal">1</span>
<span class="normal">2</span>
<span class="normal">3</span>
<span class="normal">4</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">container</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withUsername</span><span class="p">(</span><span class="s2">"customUsername"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">withPassword</span><span class="p">(</span><span class="s2">"customPassword"</span><span class="p">)</span>
<span class="w">  </span><span class="p">.</span><span class="nx">start</span><span class="p">();</span>
</code></pre></div></td></tr></table></div>
<h3 id="create-an-atlas-search-index-and-search-it">Create an Atlas Search index and search it<a class="headerlink" href="#create-an-atlas-search-index-and-search-it" title="Permanent link">&para;</a></h3>
<div class="highlight"><table class="highlighttable"><tr><td class="linenos"><div class="linenodiv"><pre><span></span><span class="normal"> 1</span>
<span class="normal"> 2</span>
<span class="normal"> 3</span>
<span class="normal"> 4</span>
<span class="normal"> 5</span>
<span class="normal"> 6</span>
<span class="normal"> 7</span>
<span class="normal"> 8</span>
<span class="normal"> 9</span>
<span class="normal">10</span>
<span class="normal">11</span>
<span class="normal">12</span>
<span class="normal">13</span>
<span class="normal">14</span>
<span class="normal">15</span>
<span class="normal">16</span>
<span class="normal">17</span>
<span class="normal">18</span>
<span class="normal">19</span>
<span class="normal">20</span>
<span class="normal">21</span>
<span class="normal">22</span>
<span class="normal">23</span>
<span class="normal">24</span>
<span class="normal">25</span>
<span class="normal">26</span>
<span class="normal">27</span>
<span class="normal">28</span>
<span class="normal">29</span>
<span class="normal">30</span>
<span class="normal">31</span>
<span class="normal">32</span>
<span class="normal">33</span>
<span class="normal">34</span>
<span class="normal">35</span>
<span class="normal">36</span>
<span class="normal">37</span>
<span class="normal">38</span>
<span class="normal">39</span>
<span class="normal">40</span>
<span class="normal">41</span>
<span class="normal">42</span>
<span class="normal">43</span>
<span class="normal">44</span>
<span class="normal">45</span>
<span class="normal">46</span>
<span class="normal">47</span>
<span class="normal">48</span>
<span class="normal">49</span>
<span class="normal">50</span>
<span class="normal">51</span>
<span class="normal">52</span>
<span class="normal">53</span>
<span class="normal">54</span>
<span class="normal">55</span>
<span class="normal">56</span>
<span class="normal">57</span>
<span class="normal">58</span>
<span class="normal">59</span>
<span class="normal">60</span></pre></div></td><td class="code"><div><pre><span></span><code><span class="k">await</span><span class="w"> </span><span class="nx">using</span><span class="w"> </span><span class="nx">atlasLocalContainer</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">MongoDBAtlasLocalContainer</span><span class="p">(</span><span class="nx">image</span><span class="p">).</span><span class="nx">start</span><span class="p">();</span>

<span class="kd">const</span><span class="w"> </span><span class="nx">db</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="nx">mongoose</span>
<span class="w">  </span><span class="p">.</span><span class="nx">createConnection</span><span class="p">(</span><span class="nx">atlasLocalContainer</span><span class="p">.</span><span class="nx">getConnectionString</span><span class="p">(),</span><span class="w"> </span><span class="p">{</span>
<span class="w">    </span><span class="nx">dbName</span><span class="o">:</span><span class="w"> </span><span class="s2">"test"</span><span class="p">,</span>
<span class="w">    </span><span class="nx">directConnection</span><span class="o">:</span><span class="w"> </span><span class="kt">true</span><span class="p">,</span>
<span class="w">  </span><span class="p">})</span>
<span class="w">  </span><span class="p">.</span><span class="nx">asPromise</span><span class="p">();</span>

<span class="k">try</span><span class="w"> </span><span class="p">{</span>
<span class="w">  </span><span class="kd">const</span><span class="w"> </span><span class="nx">collection</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="nx">db</span><span class="p">.</span><span class="nx">collection</span><span class="p">(</span><span class="s2">"test"</span><span class="p">);</span>

<span class="w">  </span><span class="k">await</span><span class="w"> </span><span class="nx">db</span><span class="p">.</span><span class="nx">createCollection</span><span class="p">(</span><span class="s2">"test"</span><span class="p">);</span>

<span class="w">  </span><span class="k">await</span><span class="w"> </span><span class="nx">collection</span><span class="p">.</span><span class="nx">createSearchIndex</span><span class="p">({</span>
<span class="w">    </span><span class="nx">name</span><span class="o">:</span><span class="w"> </span><span class="s2">"AtlasSearchIndex"</span><span class="p">,</span>
<span class="w">    </span><span class="nx">definition</span><span class="o">:</span><span class="w"> </span><span class="kt">ATLAS_SEARCH_INDEX</span><span class="p">,</span>
<span class="w">  </span><span class="p">});</span>

<span class="w">  </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">IntervalRetry</span><span class="o">&lt;</span><span class="kt">string</span><span class="w"> </span><span class="o">|</span><span class="w"> </span><span class="kc">undefined</span><span class="p">,</span><span class="w"> </span><span class="ne">Error</span><span class="o">&gt;</span><span class="p">(</span><span class="mf">10</span><span class="p">).</span><span class="nx">retryUntil</span><span class="p">(</span>
<span class="w">    </span><span class="k">async</span><span class="w"> </span><span class="p">()</span><span class="w"> </span><span class="p">=&gt;</span><span class="w"> </span><span class="p">{</span>
<span class="w">      </span><span class="kd">const</span><span class="w"> </span><span class="nx">searchIndexes</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="nx">collection</span><span class="p">.</span><span class="nx">listSearchIndexes</span><span class="p">(</span><span class="s2">"AtlasSearchIndex"</span><span class="p">).</span><span class="nx">toArray</span><span class="p">();</span>
<span class="w">      </span><span class="k">return</span><span class="w"> </span><span class="p">(</span><span class="nx">searchIndexes</span><span class="p">[</span><span class="mf">0</span><span class="p">]</span><span class="w"> </span><span class="kr">as</span><span class="w"> </span><span class="p">{</span><span class="w"> </span><span class="nx">status?</span><span class="o">:</span><span class="w"> </span><span class="kt">string</span><span class="w"> </span><span class="p">}</span><span class="w"> </span><span class="o">|</span><span class="w"> </span><span class="kc">undefined</span><span class="p">)</span><span class="o">?</span><span class="p">.</span><span class="nx">status</span><span class="p">;</span>
<span class="w">    </span><span class="p">},</span>
<span class="w">    </span><span class="p">(</span><span class="nx">status</span><span class="p">)</span><span class="w"> </span><span class="p">=&gt;</span><span class="w"> </span><span class="nx">status</span><span class="o">?</span><span class="p">.</span><span class="nx">toUpperCase</span><span class="p">()</span><span class="w"> </span><span class="o">===</span><span class="w"> </span><span class="s2">"READY"</span><span class="p">,</span>
<span class="w">    </span><span class="p">()</span><span class="w"> </span><span class="p">=&gt;</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="ne">Error</span><span class="p">(</span><span class="s2">"Atlas Search index did not become ready in time"</span><span class="p">),</span>
<span class="w">    </span><span class="mf">5</span><span class="nx">_000</span>
<span class="w">  </span><span class="p">);</span>

<span class="w">  </span><span class="k">await</span><span class="w"> </span><span class="nx">collection</span><span class="p">.</span><span class="nx">insertOne</span><span class="p">({</span><span class="w"> </span><span class="nx">test</span><span class="o">:</span><span class="w"> </span><span class="s2">"tests"</span><span class="p">,</span><span class="w"> </span><span class="nx">test2</span><span class="o">:</span><span class="w"> </span><span class="kt">123</span><span class="p">,</span><span class="w"> </span><span class="nx">test3</span><span class="o">:</span><span class="w"> </span><span class="kt">true</span><span class="w"> </span><span class="p">});</span>

<span class="w">  </span><span class="kd">const</span><span class="w"> </span><span class="nx">found</span><span class="w"> </span><span class="o">=</span><span class="w"> </span><span class="k">await</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="nx">IntervalRetry</span><span class="o">&lt;</span><span class="nx">Record</span><span class="o">&lt;</span><span class="kt">string</span><span class="p">,</span><span class="w"> </span><span class="nx">unknown</span><span class="o">&gt;</span><span class="w"> </span><span class="o">|</span><span class="w"> </span><span class="kc">null</span><span class="p">,</span><span class="w"> </span><span class="ne">Error</span><span class="o">&gt;</span><span class="p">(</span><span class="mf">10</span><span class="p">).</span><span class="nx">retryUntil</span><span class="p">(</span>
<span class="w">    </span><span class="k">async</span><span class="w"> </span><span class="p">()</span><span class="w"> </span><span class="p">=&gt;</span>
<span class="w">      </span><span class="nx">collection</span>
<span class="w">        </span><span class="p">.</span><span class="nx">aggregate</span><span class="p">([</span>
<span class="w">          </span><span class="p">{</span>
<span class="w">            </span><span class="nx">$search</span><span class="o">:</span><span class="w"> </span><span class="p">{</span>
<span class="w">              </span><span class="nx">index</span><span class="o">:</span><span class="w"> </span><span class="s2">"AtlasSearchIndex"</span><span class="p">,</span>
<span class="w">              </span><span class="nx">text</span><span class="o">:</span><span class="w"> </span><span class="p">{</span>
<span class="w">                </span><span class="nx">query</span><span class="o">:</span><span class="w"> </span><span class="s2">"test"</span><span class="p">,</span>
<span class="w">                </span><span class="nx">path</span><span class="o">:</span><span class="w"> </span><span class="s2">"test"</span><span class="p">,</span>
<span class="w">                </span><span class="nx">fuzzy</span><span class="o">:</span><span class="w"> </span><span class="p">{},</span>
<span class="w">              </span><span class="p">},</span>
<span class="w">            </span><span class="p">},</span>
<span class="w">          </span><span class="p">},</span>
<span class="w">        </span><span class="p">])</span>
<span class="w">        </span><span class="p">.</span><span class="nx">next</span><span class="p">(),</span>
<span class="w">    </span><span class="p">(</span><span class="nx">result</span><span class="p">)</span><span class="w"> </span><span class="p">=&gt;</span><span class="w"> </span><span class="nx">result</span><span class="w"> </span><span class="o">!==</span><span class="w"> </span><span class="kc">null</span><span class="p">,</span>
<span class="w">    </span><span class="p">()</span><span class="w"> </span><span class="p">=&gt;</span><span class="w"> </span><span class="ow">new</span><span class="w"> </span><span class="ne">Error</span><span class="p">(</span><span class="s2">"Atlas Search did not return a result in time"</span><span class="p">),</span>
<span class="w">    </span><span class="mf">5</span><span class="nx">_000</span>
<span class="w">  </span><span class="p">);</span>

<span class="w">  </span><span class="k">if</span><span class="w"> </span><span class="p">(</span><span class="nx">found</span><span class="w"> </span><span class="ow">instanceof</span><span class="w"> </span><span class="ne">Error</span><span class="p">)</span><span class="w"> </span><span class="p">{</span>
<span class="w">    </span><span class="k">throw</span><span class="w"> </span><span class="nx">found</span><span class="p">;</span>
<span class="w">  </span><span class="p">}</span>

<span class="w">  </span><span class="nx">expect</span><span class="p">(</span><span class="nx">found</span><span class="p">).</span><span class="nx">toMatchObject</span><span class="p">({</span><span class="w"> </span><span class="nx">test</span><span class="o">:</span><span class="w"> </span><span class="s2">"tests"</span><span class="p">,</span><span class="w"> </span><span class="nx">test2</span><span class="o">:</span><span class="w"> </span><span class="kt">123</span><span class="p">,</span><span class="w"> </span><span class="nx">test3</span><span class="o">:</span><span class="w"> </span><span class="kt">true</span><span class="w"> </span><span class="p">});</span>
<span class="p">}</span><span class="w"> </span><span class="k">finally</span><span class="w"> </span><span class="p">{</span>
<span class="w">  </span><span class="k">await</span><span class="w"> </span><span class="nx">db</span><span class="p">.</span><span class="nx">close</span><span class="p">();</span>
<span class="p">}</span>
</code></pre></div></td></tr></table></div>












                
              </article>
            </div>
          
          
<script>var target=document.getElementById(location.hash.slice(1));target&&target.name&&(target.checked=target.name.startsWith("__tabbed_"))</script>
        </div>
        
      </main>
      
        <footer class="md-footer">
  
  <div class="md-footer-meta md-typeset">
    <div class="md-footer-meta__inner md-grid">
      <div class="md-copyright">
  
  
    Made with
    <a href="https://squidfunk.github.io/mkdocs-material/" target="_blank" rel="noopener">
      Material for MkDocs
    </a>
  
</div>
      
    </div>
  </div>
</footer>
      
    </div>
    <div class="md-dialog" data-md-component="dialog">
      <div class="md-dialog__inner md-typeset"></div>
    </div>
    
    
    
      
      
      <script id="__config" type="application/json">{"annotate": null, "base": "../..", "features": ["content.code.copy"], "search": "../../assets/javascripts/workers/search.a7633da7.min.js", "tags": null, "translations": {"clipboard.copied": "Copied to clipboard", "clipboard.copy": "Copy to clipboard", "search.result.more.one": "1 more on this page", "search.result.more.other": "# more on this page", "search.result.none": "No matching documents", "search.result.one": "1 matching document", "search.result.other": "# matching documents", "search.result.placeholder": "Type to start searching", "search.result.term.missing": "Missing", "select.version": "Select version"}, "version": null}</script>
    
    
      <script src="../../assets/javascripts/bundle.a5f9d56c.min.js"></script>
      
    
  </body>
</html>